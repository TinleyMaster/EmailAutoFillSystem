const { chromium } = require('playwright');
const fs = require('fs');

// 添加Chrome检测函数
function findChromeExecutable() {
    const possiblePaths = [
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        process.env.CHROME_PATH,
        process.env.GOOGLE_CHROME_BIN
    ].filter(Boolean);
    
    for (const chromePath of possiblePaths) {
        if (fs.existsSync(chromePath)) {
            return chromePath;
        }
    }
    return null;
}

class HKPlatformAutofill {
    constructor() {
        this.browser = null;
        this.context = null;
        this.page = null;
    }

    async launch(credentials) {
        try {
            console.log('启动HK平台自动填充...');
            
            const chromeExecutable = findChromeExecutable();
            
            if (chromeExecutable) {
                // 使用系统Chrome
                console.log('使用系统Chrome浏览器:', chromeExecutable);
                this.browser = await chromium.launch({
                    headless: false,
                    executablePath: chromeExecutable,
                    args: [
                        '--disable-web-security',
                        '--disable-features=VizDisplayCompositor',
                        '--disable-blink-features=AutomationControlled',
                        '--no-first-run',
                        '--disable-extensions',
                        '--disable-default-apps',
                        '--disable-dev-shm-usage',
                        '--disable-gpu',
                        '--no-sandbox',
                        '--disable-setuid-sandbox',
                        '--disable-site-isolation-trials',
                        '--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                        '--ignore-certificate-errors',
                        '--ignore-ssl-errors',
                        '--ignore-certificate-errors-spki-list',
                        '--ignore-certificate-errors-ssl-errors',
                        '--allow-running-insecure-content'
                    ]
                });
            } else {
                // 回退到Playwright内置浏览器
                console.log('系统Chrome未找到，使用Playwright内置浏览器');
                this.browser = await chromium.launch({
                    headless: false,
                    args: [
                        '--disable-web-security',
                        '--disable-features=VizDisplayCompositor',
                        '--disable-blink-features=AutomationControlled',
                        '--no-first-run',
                        '--disable-extensions',
                        '--disable-default-apps',
                        '--disable-dev-shm-usage',
                        '--disable-gpu',
                        '--no-sandbox',
                        '--disable-setuid-sandbox',
                        '--disable-site-isolation-trials',
                        '--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                        '--ignore-certificate-errors',
                        '--ignore-ssl-errors',
                        '--ignore-certificate-errors-spki-list',
                        '--ignore-certificate-errors-ssl-errors',
                        '--allow-running-insecure-content'
                    ]
                });
            }

            // 创建浏览器上下文
            this.context = await this.browser.newContext({
                ignoreHTTPSErrors: true,
                timeout: 60000,
                userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                viewport: { width: 1920, height: 1080 },
                locale: 'zh-CN'
            });

            // 创建新页面
            this.page = await this.context.newPage();

            // 如果用户有LimitedIP，则拦截请求并添加IP伪装头
            if (credentials.limitedIP) {
                console.log('✓ 检测到用户限制IP，将伪装为:', credentials.limitedIP);
                
                await this.page.route('**/*', async (route) => {
                    const headers = {
                        ...route.request().headers(),
                        'X-Forwarded-For': credentials.limitedIP,
                        'X-Real-IP': credentials.limitedIP,
                        'X-Originating-IP': credentials.limitedIP,
                        'CF-Connecting-IP': credentials.limitedIP,
                        'True-Client-IP': credentials.limitedIP
                    };
                    
                    await route.continue({ headers });
                });
            } else {
                console.log('✓ 用户无限制IP设置，使用真实IP访问');
            }

            // 导航到HK平台登录页面
            const targetUrl = 'http://47.57.188.218:8090/'; 
            console.log(`正在导航到: ${targetUrl}`);
            
            await this.page.goto(targetUrl, { 
                waitUntil: 'domcontentloaded',
                timeout: 30000 
            });

            // 等待页面加载完成
            await this.page.waitForTimeout(2000);

            // 尝试填充登录信息
            await this.fillLoginForm(credentials);

            return {
                success: true,
                message: 'HK平台已启动，请在浏览器中完成登录'
            };

        } catch (error) {
            console.error('HK平台启动失败:', error);
            await this.cleanup();
            return {
                success: false,
                error: `启动失败: ${error.message}`
            };
        }
    }

    async fillLoginForm(credentials) {
        try {
            console.log('开始填充登录表单...');

            // 多种用户名输入框选择器
            const usernameSelectors = [
                'input[name="username"]',
                'input[name="userName"]',
                'input[name="account"]',
                'input[name="email"]',
                'input[type="text"]',
                'input[placeholder*="用户名"]',
                'input[placeholder*="账号"]',
                'input[placeholder*="邮箱"]',
                'input[id*="username"]',
                'input[id*="account"]',
                'input[id*="email"]',
                'input[id*="user"]',
                '#username',
                '#account',
                '#email',
                '#user'
            ];

            // 多种密码输入框选择器
            const passwordSelectors = [
                'input[name="password"]',
                'input[type="password"]',
                'input[placeholder*="密码"]',
                'input[id*="password"]',
                'input[id*="pwd"]',
                '#password',
                '#pwd'
            ];

            // 查找并填充用户名
            let usernameInput = null;
            for (const selector of usernameSelectors) {
                try {
                    usernameInput = await this.page.$(selector);
                    if (usernameInput && await usernameInput.isVisible()) {
                        console.log(`找到用户名输入框: ${selector}`);
                        break;
                    }
                } catch (e) {
                    // 继续尝试下一个选择器
                }
            }

            if (usernameInput) {
                await usernameInput.click();
                await usernameInput.fill(credentials.username);
                console.log('用户名已填充');
            } else {
                console.log('未找到用户名输入框');
            }

            // 查找并填充密码
            let passwordInput = null;
            for (const selector of passwordSelectors) {
                try {
                    passwordInput = await this.page.$(selector);
                    if (passwordInput && await passwordInput.isVisible()) {
                        console.log(`找到密码输入框: ${selector}`);
                        break;
                    }
                } catch (e) {
                    // 继续尝试下一个选择器
                }
            }

            if (passwordInput) {
                await passwordInput.click();
                await passwordInput.fill(credentials.password);
                console.log('密码已填充');
            } else {
                console.log('未找到密码输入框');
            }

            // 查找登录按钮（不高亮显示）
            const loginButtonSelectors = [
                'button[type="submit"]',
                'input[type="submit"]',
                'button:has-text("登录")',
                'button:has-text("登錄")',
                'button:has-text("Login")',
                'button:has-text("Sign In")',
                'a:has-text("登录")',
                'a:has-text("登錄")',
                '.login-btn',
                '.btn-login',
                '#login',
                '#loginBtn',
                '.submit-btn'
            ];

            let loginButton = null;
            for (const selector of loginButtonSelectors) {
                try {
                    loginButton = await this.page.$(selector);
                    if (loginButton && await loginButton.isVisible()) {
                        console.log(`找到登录按钮: ${selector}`);
                        break;
                    }
                } catch (e) {
                    // 继续尝试下一个选择器
                }
            }

            if (loginButton) {
                console.log('登录按钮已找到');
            } else {
                console.log('未找到登录按钮');
            }

            // 检查是否有验证码
            const captchaSelectors = [
                'input[name*="captcha"]',
                'input[name*="code"]',
                'input[placeholder*="验证码"]',
                'input[placeholder*="验证"]',
                'input[id*="captcha"]',
                'input[id*="code"]',
                '.captcha',
                '.verification-code'
            ];

            let hasCaptcha = false;
            for (const selector of captchaSelectors) {
                try {
                    const captchaInput = await this.page.$(selector);
                    if (captchaInput && await captchaInput.isVisible()) {
                        hasCaptcha = true;
                        await this.page.evaluate((element) => {
                            element.style.border = '2px solid #faad14';
                            element.style.backgroundColor = '#fffbe6';
                        }, captchaInput);
                        console.log('检测到验证码输入框，已高亮显示');
                        break;
                    }
                } catch (e) {
                    // 继续检查
                }
            }

            if (hasCaptcha) {
                // 在页面上显示提示信息
                await this.page.evaluate(() => {
                    const notice = document.createElement('div');
                    notice.style.cssText = `
                        position: fixed;
                        top: 20px;
                        right: 20px;
                        background: #faad14;
                        color: white;
                        padding: 15px 20px;
                        border-radius: 8px;
                        font-size: 16px;
                        font-weight: bold;
                        z-index: 10000;
                        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
                    `;
                    notice.textContent = '⚠️ 请手动输入验证码后点击登录';
                    document.body.appendChild(notice);
                });
            }

        } catch (error) {
            console.error('填充登录表单失败:', error);
        }
    }

    async cleanup() {
        try {
            if (this.page) {
                await this.page.close();
            }
            if (this.context) {
                await this.context.close();
            }
            if (this.browser) {
                await this.browser.close();
            }
        } catch (error) {
            console.error('清理资源失败:', error);
        }
    }
}

module.exports = HKPlatformAutofill;
