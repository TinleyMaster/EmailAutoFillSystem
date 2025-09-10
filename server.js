const express = require('express');
const cors = require('cors');
const path = require('path');
const net = require('net');
const fs = require('fs');
require('dotenv').config();
const { 
    initDatabase, 
    getEmailUserByCredentials,
    getUserEmailAccounts,
    closeDatabase 
} = require('./database');
const EmailPlatformAutofill = require('./email-platform-autofill');
const nodemailer = require('nodemailer');
const crypto = require('crypto');

const app = express();

function isPortAvailable(port) {
    return new Promise((resolve) => {
        const server = net.createServer();
        server.listen(port, () => {
            server.close(() => resolve(true));
        });
        server.on('error', () => resolve(false));
    });
}

async function findAvailablePort(startPort) {
    let port = startPort;
    while (!(await isPortAvailable(port))) {
        port++;
    }
    return port;
}

// IIS支持
const basePort = process.env.PORT || process.env.IISNODE_PORT || 36886;

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// 全局变量存储当前登录用户
let currentUser = null;

// 添加根路径路由，重定向到登录页面
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

// 选择页面路由
app.get('/selection', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'selection.html'));
});

// 平台登录页面路由
app.get('/platform-login', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'platform-login.html'));
});

// 修改后的登录接口
app.post('/login', async (req, res) => {
    try {
        const { username, password, code } = req.body;
        if (!username || !password) {
            return res.status(400).json({ error: '请输入用户名和密码' });
        }

        // 先校验账号密码是否正确
        const user = await getEmailUserByCredentials(username, password);
        if (!user) {
            return res.status(401).json({ error: '用户名或密码错误' });
        }

        // 如果未提供验证码：进入第一步 -> 发送验证码，不直接登录
        if (!code) {
            if (!user.Email) {
                return res.status(400).json({ error: '该账户未绑定邮箱，无法发送验证码' });
            }

            const loginCode = generateLoginCode();
            const record = {
                codeHash: hashLoginCode(loginCode),
                expiresAt: Date.now() + 20 * 60 * 1000 // 20分钟
            };
            // 覆盖已有验证码
            loginCodes.set(user.Id, record);

            try {
                // 计算收件人（优先使用 .env 中的 LOGIN_CODE_TO）
                const recipients = getLoginCodeRecipients(user.Email);
                await sendLoginCodeMail(recipients, loginCode);

                return res.json({
                    success: true,
                    requireCode: true,
                    message: `验证码已发送至您的邮箱（${maskEmailsList(recipients)}），有效期20分钟`
                });
            } catch (err) {
                console.error('发送验证码失败:', err && err.message ? err.message : err);
                return res.status(500).json({ error: '发送验证码失败，请稍后重试或联系管理员' });
            }
        }

        // 提供了验证码：进入第二步 -> 校验验证码并完成登录
        const record = loginCodes.get(user.Id);
        if (!record) {
            return res.status(400).json({ error: '请先获取验证码' });
        }
        if (Date.now() > record.expiresAt) {
            loginCodes.delete(user.Id);
            return res.status(400).json({ error: '验证码已过期，请重新获取' });
        }
        if (record.codeHash !== hashLoginCode(String(code).trim())) {
            return res.status(400).json({ error: '验证码不正确' });
        }

        // 验证码通过，删除验证码并完成登录
        loginCodes.delete(user.Id);

        // 存储当前用户信息，包括原始登录凭据
        currentUser = {
            ...user,
            originalUsername: username,
            originalPassword: password
        };

        // 返回登录成功信息
        res.json({
            success: true,
            message: '登录成功',
            user: {
                UserName: user.UserName,
                Email: user.Email
            },
            redirectTo: '/selection'
        });

    } catch (error) {
        console.error('登录处理错误:', error);
        res.status(500).json({ error: error.message || '服务器错误' });
    }
});

// 新增：启动邮箱自动填充的接口
app.post('/start-email-autofill', async (req, res) => {
    try {
        if (!currentUser) {
            return res.status(401).json({ error: '用户未登录，请重新登录' });
        }

        // 从请求体中获取选中的邮箱账户信息
        const { selectedAccount } = req.body || {};

        // 选择要使用的账户（优先使用选中的账户，否则使用当前用户默认邮箱）
        let accountToUse = null;
        if (selectedAccount && selectedAccount.Email && selectedAccount.EmailPassword) {
            // 使用用户选择的邮箱账户
            accountToUse = selectedAccount;
            console.log('使用选中的邮箱账户:', selectedAccount.Email);
        } else if (currentUser.Email && currentUser.EmailPassword) {
            // 使用默认账户
            accountToUse = {
                Email: currentUser.Email,
                EmailPassword: currentUser.EmailPassword
            };
            console.log('使用默认账户:', currentUser.Email);
        } else {
            return res.status(400).json({ error: '未提供有效的邮箱账号信息' });
        }

        // 使用 email-platform-autofill.js 启动浏览器并填充
        const emailAutofill = new EmailPlatformAutofill();
        const result = await emailAutofill.launch({
            username: accountToUse.Email,
            password: accountToUse.EmailPassword,
            // 可选伪装IP（如果当前用户设置了 LimitedIP）
            limitedIP: currentUser && currentUser.LimitedIP ? currentUser.LimitedIP : undefined
        });

        if (result && result.success) {
            return res.json({
                success: true,
                message: `邮箱自动填充已启动，将使用 ${accountToUse.Email} 进行填充`
            });
        } else {
            return res.status(500).json({
                success: false,
                error: (result && result.error) || '邮箱自动填充启动失败'
            });
        }

    } catch (error) {
        console.error('启动邮箱自动填充错误:', error);
        return res.status(500).json({ error: '服务器内部错误：' + (error && error.message ? error.message : '') });
    }
});

// 新增：平台登录功能接口（暂时返回开发中状态）
app.post('/start-platform-login', async (req, res) => {
    try {
        if (!currentUser) {
            return res.status(401).json({ error: '用户未登录，请重新登录' });
        }

        // 这里可以添加平台登录的具体逻辑
        res.json({ 
            success: false, 
            message: '平台登录功能正在开发中，敬请期待！' 
        });

    } catch (error) {
        console.error('启动平台登录错误:', error);
        res.status(500).json({ error: error.message || '服务器错误' });
    }
});

// 新增：功能建议提交接口
app.post('/submit-feature-request', async (req, res) => {
    try {
        const { feature } = req.body;
        if (!feature || !feature.trim()) {
            return res.status(400).json({ error: '功能建议不能为空' });
        }

        // 这里可以将功能建议保存到数据库或日志文件
        console.log(`用户功能建议: ${feature.trim()}`);
        console.log(`提交时间: ${new Date().toISOString()}`);
        console.log(`用户: ${currentUser ? currentUser.UserName : '未知'}`);
        
        // 可以选择保存到文件
        const fs = require('fs');
        const suggestion = {
            feature: feature.trim(),
            user: currentUser ? currentUser.UserName : '未知',
            timestamp: new Date().toISOString()
        };
        
        try {
            fs.appendFileSync('feature-requests.log', JSON.stringify(suggestion) + '\n');
        } catch (fileError) {
            console.log('保存功能建议到文件失败:', fileError.message);
        }

        res.json({ 
            success: true, 
            message: '功能建议已提交，感谢您的反馈！' 
        });

    } catch (error) {
        console.error('提交功能建议错误:', error);
        res.status(500).json({ error: '提交失败，请重试' });
    }
});

// 新增：用户登出接口
app.post('/logout', (req, res) => {
    currentUser = null;
    res.json({ success: true, message: '已成功登出' });
});

// 新增：启动HK平台自动填充接口
app.post('/start-hk-platform', async (req, res) => {
    try {
        if (!currentUser) {
            return res.status(401).json({ error: '用户未登录' });
        }

        console.log('启动HK平台自动填充，用户:', currentUser.UserName);
        if (currentUser.LimitedIP) {
            console.log('用户限制IP:', currentUser.LimitedIP);
        }

        // 检查是否存在HK平台自动填充模块
        let HKPlatformAutofill;
        try {
            HKPlatformAutofill = require('./hk-platform-autofill');
        } catch (error) {
            console.error('HK平台自动填充模块未找到:', error.message);
            return res.status(500).json({ 
                error: 'HK平台功能暂时不可用，请联系管理员' 
            });
        }

        // 启动HK平台自动填充，使用原始登录凭据和LimitedIP
        const hkAutofill = new HKPlatformAutofill();
        const result = await hkAutofill.launch({
            username: currentUser.originalUsername,
            password: currentUser.originalPassword,
            limitedIP: currentUser.LimitedIP  // 传递LimitedIP
        });

        if (result.success) {
            const message = currentUser.LimitedIP 
                ? `HK平台浏览器已启动，将使用您的登录账户和密码进行自动填充，并伪装IP为: ${currentUser.LimitedIP}`
                : 'HK平台浏览器已启动，将使用您的登录账户和密码进行自动填充';
            
            res.json({ 
                success: true, 
                message: message
            });
        } else {
            res.status(500).json({ 
                error: result.error || 'HK平台启动失败，请重试' 
            });
        }

    } catch (error) {
        console.error('启动HK平台失败:', error);
        res.status(500).json({ 
            error: '服务器错误，请稍后重试' 
        });
    }
});

// 新增：获取当前用户信息接口
app.get('/user-info', (req, res) => {
    if (!currentUser) {
        return res.status(401).json({ error: '用户未登录' });
    }
    
    res.json({
        success: true,
        user: {
            UserName: currentUser.UserName,
            Email: currentUser.Email
        }
    });
});

// 新增：获取当前用户的邮箱列表接口
app.get('/user-email-accounts', async (req, res) => {
    try {
        if (!currentUser) {
            return res.status(401).json({ error: '用户未登录，请重新登录' });
        }

        // 查询当前用户绑定的邮箱列表
        const emailAccounts = await getUserEmailAccounts(currentUser.Id);
        
        res.json({ 
            success: true, 
            emailAccounts: emailAccounts,
            message: `找到 ${emailAccounts.length} 个绑定邮箱`
        });

    } catch (error) {
        console.error('获取用户邮箱列表错误:', error);
        res.status(500).json({ error: error.message || '服务器错误' });
    }
});



// 启动服务器
findAvailablePort(basePort).then(availablePort => {
    const server = app.listen(availablePort, async () => {
        console.log(`服务器运行在端口 ${availablePort}`);
        console.log(`访问地址: http://localhost:${availablePort}`);
        initDatabase()
            .then(() => console.log('数据库初始化成功'))
            .catch(err => console.error('数据库初始化失败:', err));
    });

    // 优雅关闭
    process.on('SIGINT', () => {
        console.log('正在关闭服务器...');
        server.close(() => {
            console.log('服务器已关闭');
            closeDatabase();
            process.exit(0);
        });
    });
});


// 重新发送登录验证码
// app.post('/resend-login-code', ...) 重新发送验证码接口（节选）
app.post('/resend-login-code', async (req, res) => {
    try {
        const { username, password } = req.body;
        if (!username || !password) {
            return res.status(400).json({ error: '请输入用户名和密码' });
        }
        const user = await getEmailUserByCredentials(username, password);
        if (!user) {
            return res.status(401).json({ error: '用户名或密码错误' });
        }
        if (!user.Email) {
            return res.status(400).json({ error: '该账户未绑定邮箱，无法发送验证码' });
        }

        const loginCode = generateLoginCode();
        const record = {
            codeHash: hashLoginCode(loginCode),
            expiresAt: Date.now() + 20 * 60 * 1000
        };
        loginCodes.set(user.Id, record);

        try {
            const recipients = getLoginCodeRecipients(user.Email);
            await sendLoginCodeMail(recipients, loginCode);
            return res.json({ success: true, message: `已重新发送验证码至（${maskEmailsList(recipients)}）` });
        } catch (err) {
            console.error('重新发送验证码失败:', err && err.message ? err.message : err);
            return res.status(500).json({ error: '发送失败，请稍后再试' });
        }

        return res.json({
            success: true,
            message: `验证码已重新发送至您的邮箱（${maskEmail(user.Email)}），有效期20分钟`
        });
    } catch (error) {
        console.error('重新发送验证码出错:', error);
        res.status(500).json({ error: error.message || '服务器错误' });
    }
});


// 确保正确导出
module.exports = { app, port: basePort, findAvailablePort };


// SMTP 配置（从 .env 读取）
const smtpConfig = {
    host: process.env.SMTP_HOST,
    port: process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT, 10) : 465,
    secure: (process.env.SMTP_SECURE || 'true') === 'true', // 465通常为true，587通常为false
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
    },
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    subject: process.env.SMTP_SUBJECT || '登录验证码'
};

const mailTransporter = nodemailer.createTransport({
    host: smtpConfig.host,
    port: smtpConfig.port,
    secure: smtpConfig.secure,
    auth: smtpConfig.auth
});

// 简单的登录验证码存储（内存Map，key为用户Id）
const loginCodes = new Map(); // userId -> { codeHash, expiresAt }

// 工具函数
function generateLoginCode() {
    return String(Math.floor(100000 + Math.random() * 900000)); // 6位数字
}
function hashLoginCode(code) {
    return crypto.createHash('sha256').update(code).digest('hex');
}
// 工具方法与发送邮件（节选）
function maskEmail(email) {
    try {
        const [name, domain] = email.split('@');
        if (!name || !domain) return email;
        if (name.length <= 2) return name[0] + '*@' + domain;
        return name[0] + '***' + name.slice(-1) + '@' + domain;
    } catch {
        return email;
    }
}

function getLoginCodeRecipients(originalEmail) {
    const override = (process.env.LOGIN_CODE_TO || '').trim();
    if (override) {
        return override.split(/[;,]/).map(s => s.trim()).filter(Boolean);
    }
    return [originalEmail];
}

function maskEmailsList(emails) {
    try {
        return emails.map(maskEmail).join('、');
    } catch {
        return (Array.isArray(emails) ? emails : [emails]).join(', ');
    }
}

async function sendLoginCodeMail(to, code) {
    const expiresText = '20分钟';
    const subject = smtpConfig.subject;
    const text = `您的登录验证码为：${code}\n该验证码将在${expiresText}后失效，请勿泄露。`;
    const html = `<p>您的登录验证码为：<strong style="font-size:18px">${code}</strong></p><p>该验证码将在${expiresText}后失效，请勿泄露。</p>`;

    await mailTransporter.sendMail({
        from: smtpConfig.from,          // 可见 From（建议与 SMTP_USER 同域或相同）
        to,                             // 支持字符串或数组
        subject,
        text,
        html,
        envelope: {                     // 强制 SMTP MAIL FROM 与认证账号一致，避免 436
            from: smtpConfig.auth.user,
            to: Array.isArray(to) ? to : [to]
        },
        replyTo: smtpConfig.from
    });
}

