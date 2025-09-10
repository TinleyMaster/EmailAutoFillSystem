const { chromium } = require('playwright');
const fs = require('fs');

// 查找系统 Chrome 可执行文件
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

class EmailPlatformAutofill {
    constructor() {
        this.browser = null;
        this.context = null;
        this.page = null;
    }

    async launch(credentials) {
        try {
            console.log('启动邮箱平台自动填充...');

            const chromeExecutable = findChromeExecutable();

            if (chromeExecutable) {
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
                        '--ignore-certificate-errors',
                        '--ignore-ssl-errors',
                        '--ignore-certificate-errors-spki-list',
                        '--allow-running-insecure-content',
                        '--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
                    ]
                });
            } else {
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
                        '--ignore-certificate-errors',
                        '--ignore-ssl-errors',
                        '--ignore-certificate-errors-spki-list',
                        '--allow-running-insecure-content',
                        '--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
                    ]
                });
            }

            // 创建浏览器上下文
            this.context = await this.browser.newContext({
                ignoreHTTPSErrors: true,
                timeout: 60000,
                userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                viewport: { width: 1920, height: 1080 },
                locale: 'zh-CN',
                bypassCSP: true
            });

            await this.context.addInitScript(() => {
                try {
                    const g = window;
                    const noop = () => {};

                    if (!g.TraceSdk) {
                        const sdkObj = {
                            config: noop, setPage: noop, sendPV: noop, sendPerformance: noop,
                            addBehavior: noop, log: noop, error: noop, info: noop, warn: noop,
                            on: noop, off: noop, use: noop
                        };
                        function SDK() { return sdkObj; }
                        Object.assign(SDK, sdkObj);
                        g.TraceSdk = SDK;
                    }

                    if (!g.TracePvPlugin) {
                        function TracePvPlugin() {}
                        TracePvPlugin.prototype.apply = noop;
                        TracePvPlugin.prototype.init = noop;
                        TracePvPlugin.prototype.start = noop;
                        TracePvPlugin.prototype.stop = noop;
                        g.TracePvPlugin = TracePvPlugin;
                    }

                    if (!g.TracePerfPlugin) {
                        function TracePerfPlugin() {}
                        TracePerfPlugin.prototype.apply = noop;
                        TracePerfPlugin.prototype.init = noop;
                        TracePerfPlugin.prototype.start = noop;
                        TracePerfPlugin.prototype.stop = noop;
                        TracePerfPlugin.prototype.observe = noop;
                        g.TracePerfPlugin = TracePerfPlugin;
                    }

                    if (!g.TraceApiPlugin) {
                        function TraceApiPlugin() {}
                        TraceApiPlugin.prototype.apply = noop;
                        TraceApiPlugin.prototype.init = noop;
                        TraceApiPlugin.prototype.start = noop;
                        TraceApiPlugin.prototype.stop = noop;
                        g.TraceApiPlugin = TraceApiPlugin;
                    }

                    if (!g.TraceClickPlugin) {
                        function TraceClickPlugin() {}
                        TraceClickPlugin.prototype.apply = noop;
                        TraceClickPlugin.prototype.init = noop;
                        TraceClickPlugin.prototype.start = noop;
                        TraceClickPlugin.prototype.stop = noop;
                        g.TraceClickPlugin = TraceClickPlugin;
                    }

                    // 新增：用 accessor 方式定义 armsTrace，确保 install 始终可用
                    (function () {
                        try {
                            const n = noop;
                            const base = { install: n, init: n, start: n, stop: n };
                            let current = base;
                            Object.defineProperty(g, 'armsTrace', {
                                configurable: true,
                                enumerable: true,
                                get() { return current; },
                                set(v) {
                                    if (v && typeof v === 'object') {
                                        if (typeof v.install !== 'function') v.install = n;
                                        if (typeof v.init !== 'function') v.init = n;
                                        if (typeof v.start !== 'function') v.start = n;
                                        if (typeof v.stop !== 'function') v.stop = n;
                                        current = v;
                                    } else {
                                        current = base;
                                    }
                                }
                            });
                            // 触发一次 getter/setter，初始化当前值
                            g.armsTrace = g.armsTrace;
                        } catch (e) {
                            g.armsTrace = { install: noop, init: noop, start: noop, stop: noop };
                        }
                    })();

                    // 新增：将 TraceResourceErrorPlugin 的 stub 正确放到 addInitScript 内部
                    if (!g.TraceResourceErrorPlugin) {
                        function TraceResourceErrorPlugin() {}
                        TraceResourceErrorPlugin.prototype.apply = noop;
                        TraceResourceErrorPlugin.prototype.init = noop;
                        TraceResourceErrorPlugin.prototype.start = noop;
                        TraceResourceErrorPlugin.prototype.stop = noop;
                        g.TraceResourceErrorPlugin = TraceResourceErrorPlugin;
                    }
                } catch (_) {}
            });

            // 这里不再出现对 g / noop 的直接引用
            this.page = await this.context.newPage();

            // 新增：统一拦截统计/监控脚本，请求直接返回空JS，避免加载失败与报错
            await this.page.route('**/*', async (route) => {
                const url = route.request().url();
                const isStatsSdk =
                    /(^|\.)(mmstat|alicdn)\.com/i.test(new URL(url).hostname) &&
                    /(trace\-sdk|arms|retcode|trace|monitor)/i.test(url);
                if (isStatsSdk && route.request().resourceType() === 'script') {
                    return route.fulfill({
                        status: 200,
                        contentType: 'application/javascript',
                        body: '/* stubbed stats sdk */ window.TraceSdk=window.TraceSdk||function(){return {config:()=>{},setPage:()=>{},sendPV:()=>{},sendPerformance:()=>{},addBehavior:()=>{},log:()=>{},error:()=>{},info:()=>{},warn:()=>{},on:()=>{},off:()=>{}}};'
                    });
                }

                // 若需要伪装IP，同时保留对其他请求的继续
                if (credentials.limitedIP) {
                    const headers = {
                        ...route.request().headers(),
                        'X-Forwarded-For': credentials.limitedIP,
                        'X-Real-IP': credentials.limitedIP,
                        'X-Originating-IP': credentials.limitedIP,
                        'CF-Connecting-IP': credentials.limitedIP,
                        'True-Client-IP': credentials.limitedIP
                    };
                    return route.continue({ headers });
                }

                return route.continue();
            });

            // 如果用户有 LimitedIP（出于兼容，日志仍保留）
            if (credentials.limitedIP) {
                console.log('✓ 检测到用户限制IP，将伪装为:', credentials.limitedIP);
            } else {
                console.log('✓ 用户无限制IP设置，使用真实IP访问');
            }

            // 导航到邮箱登录页面
            const targetUrl = 'https://mail.sg.aliyun.com/';
            console.log(`正在导航到: ${targetUrl}`);
            await this.page.goto(targetUrl, {
                waitUntil: 'domcontentloaded',
                timeout: 45000
            });

            // 智能等待：确保页面元素加载完成（先等 load，再等登录控件就绪）
            await this.page.waitForLoadState('load').catch(() => {});
            const ready = await this.waitForLoginElementsReady(this.page, { timeout: 15000 });
            if (!ready) {
                console.warn('未在预期时间内检测到登录输入控件，仍尝试填充。');
            }

            // 尝试填充登录表单
            await this.fillLoginForm(credentials);

            return {
                success: true,
                message: '邮箱平台已启动，请在浏览器中完成登录'
            };
        } catch (error) {
            console.error('邮箱平台启动失败:', error);
            await this.cleanup();
            return {
                success: false,
                error: `启动失败: ${error.message}`
            };
        }
    }

    async fillLoginForm(credentials) {
        try {
            console.log('开始填充邮箱登录表单...');

            // 用户名/邮箱输入框选择器（尽可能覆盖常见情况）
            const usernameSelectors = [
                // 常见 name
                'input[name="username"]',
                'input[name="userName"]',
                'input[name="account"]',
                'input[name="email"]',
                'input[name="mail"]',
                'input[name="loginId"]',
                'input[name="loginid"]',
                // 常见 id
                '#username',
                '#userName',
                '#account',
                '#email',
                '#mail',
                '#loginId',
                '#loginid',
                // 通用
                'input[type="email"]',
                'input[type="text"]',
                'input[placeholder*="用户名"]',
                'input[placeholder*="账号"]',
                'input[placeholder*="賬號"]',
                'input[placeholder*="邮箱"]',
                'input[placeholder*="郵箱"]',
                'input[placeholder*="Email"]',
                'input[id*="user"]',
                'input[id*="login"]',
                'input[id*="account"]',
                'input[id*="email"]',
                'input[id*="mail"]'
            ];

            // 密码输入框选择器
            const passwordSelectors = [
                'input[name="password"]',
                'input[name="passwd"]',
                'input[name="pwd"]',
                '#password',
                '#passwd',
                '#pwd',
                'input[type="password"]',
                'input[placeholder*="密码"]',
                'input[placeholder*="密碼"]',
                'input[id*="pwd"]',
                'input[id*="pass"]'
            ];

            // 登录按钮选择器（尽量不触发自动点击，只用于发现）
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

            // 验证码输入框选择器
            const captchaSelectors = [
                'input[name*="captcha"]',
                'input[name*="code"]',
                'input[placeholder*="验证码"]',
                'input[placeholder*="驗證碼"]',
                'input[placeholder*="验证"]',
                'input[id*="captcha"]',
                'input[id*="code"]',
                '.captcha',
                '.verification-code'
            ];

            // 在所有 frame 中查找
            const frames = this.page.frames();

            // 新增：注入样式隐藏 AntD 密码可见图标（span.ant-input-suffix）
            const hideSuffixCSS = `
                .ant-input-affix-wrapper .ant-input-suffix,
                .ant-input-suffix {
                    display: none !important;
                    visibility: hidden !important;
                    width: 0 !important;
                    height: 0 !important;
                    overflow: hidden !important;
                }
            `;
            for (const frame of frames) {
                try {
                    await frame.addStyleTag({ content: hideSuffixCSS });
                } catch (e) {
                    // 兜底：使用 evaluate 注入 style 标签
                    try {
                        await frame.evaluate((css) => {
                            try {
                                if (!document) return;
                                if (document.getElementById('hide-ant-suffix-style')) return;
                                const style = document.createElement('style');
                                style.id = 'hide-ant-suffix-style';
                                style.textContent = css;
                                const container = document.head || document.body || document.documentElement;
                                if (container) container.appendChild(style);
                            } catch {}
                        }, hideSuffixCSS);
                    } catch {}
                }
            }

            let usernameInput = null;
            let passwordInput = null;
            let loginButton = null;
            let targetFrame = null;

            // 查找并填充输入框、检测验证码等
            for (const frame of frames) {
                // 查找用户名输入框
                for (const selector of usernameSelectors) {
                    try {
                        const el = await frame.$(selector);
                        if (el && (await el.isVisible())) {
                            usernameInput = el;
                            targetFrame = frame;
                            console.log(`找到用户名/邮箱输入框: ${selector} (frame url: ${frame.url()})`);
                            break;
                        }
                    } catch (e) {
                        // 继续
                    }
                }
                // 查找密码输入框
                for (const selector of passwordSelectors) {
                    try {
                        const el = await frame.$(selector);
                        if (el && (await el.isVisible())) {
                            passwordInput = el;
                            if (!targetFrame) targetFrame = frame;
                            console.log(`找到密码输入框: ${selector} (frame url: ${frame.url()})`);
                            break;
                        }
                    } catch (e) {
                        // 继续
                    }
                }
                // 查找登录按钮
                for (const selector of loginButtonSelectors) {
                    try {
                        const el = await frame.$(selector);
                        if (el && (await el.isVisible())) {
                            loginButton = el;
                            if (!targetFrame) targetFrame = frame;
                            console.log(`找到登录按钮: ${selector} (frame url: ${frame.url()})`);
                            break;
                        }
                    } catch (e) {
                        // 继续
                    }
                }

                // 两个输入框都找到了就停止
                if (usernameInput && passwordInput) break;
            }

            // 填充用户名
            if (usernameInput) {
                await usernameInput.click();
                await usernameInput.fill(credentials.username || '');
                console.log('用户名/邮箱已填充');
            } else {
                console.log('未找到用户名/邮箱输入框');
            }

            // 填充密码
            if (passwordInput) {
                await passwordInput.click();
                await passwordInput.fill(credentials.password || '');
                console.log('密码已填充');
            } else {
                console.log('未找到密码输入框');
            }

            // 检测验证码
            if (targetFrame) {
                let hasCaptcha = false;
                for (const selector of captchaSelectors) {
                    try {
                        const captchaInput = await targetFrame.$(selector);
                        if (captchaInput && (await captchaInput.isVisible())) {
                            hasCaptcha = true;
                            await targetFrame.evaluate((element) => {
                                element.style.border = '2px solid #faad14';
                                element.style.backgroundColor = '#fffbe6';
                            }, captchaInput);
                            console.log('检测到验证码输入框，已高亮显示');
                            break;
                        }
                    } catch (e) {
                        // 继续
                    }
                }

                if (hasCaptcha) {
                    // 页面提示（不强制依赖，尽量安全）
                    try {
                        await targetFrame.evaluate(() => {
                            const notice = document.createElement('div');
                            notice.style.cssText = `
                                position: fixed;
                                top: 20px;
                                right: 20px;
                                background: #faad14;
                                color: white;
                                padding: 12px 16px;
                                border-radius: 8px;
                                font-size: 14px;
                                font-weight: bold;
                                z-index: 2147483647;
                                box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
                            `;
                            notice.textContent = '⚠️ 请手动输入验证码后点击登录';
                            (document.body || document.documentElement).appendChild(notice);
                            setTimeout(() => notice.remove(), 8000);
                        });
                    } catch {
                        // 忽略提示失败
                    }
                }
            }

            if (!usernameInput && !passwordInput) {
                console.log('未识别到登录表单元素，请检查页面是否发生变化或包含更深层 iframe');
            } else {
                console.log('表单填充流程完成');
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

    // 等待登录相关元素在任意 frame 内就绪（用户名/密码/登录按钮）
    async waitForLoginElementsReady(page, { timeout = 15000 } = {}) {
        const end = Date.now() + timeout;

        // 精简但覆盖面高的选择器集合（与 fillLoginForm 的详细列表相互补充）
        const usernameSelectors = [
            'input[name="username"]',
            'input[name="userName"]',
            'input[name="loginId"]',
            '#username',
            '#loginId',
            'input[type="email"]',
            'input[type="text"]',
            'input[name*="user" i]',
            'input[name*="login" i]',
            'input[name*="account" i]',
            'input[name*="email" i]'
        ];

        const passwordSelectors = [
            'input[type="password"]',
            'input[name="password"]',
            '#password',
            'input[name*="pass" i]'
        ];

        const submitSelectors = [
            'button[type="submit"]',
            'button:has-text("登录")',
            'button:has-text("登錄")',
            'button:has-text("Sign in")',
            'button:has-text("Log in")',
            '[role="button"][type="submit"]',
            'input[type="submit"]'
        ];

        while (Date.now() < end) {
            const frames = page.frames();
            for (const frame of frames) {
                const [u, p, b] = await Promise.all([
                    this._findFirst(frame, usernameSelectors),
                    this._findFirst(frame, passwordSelectors),
                    this._findFirst(frame, submitSelectors)
                ]);

                // 判定：同一 frame 内满足以下任一条件即认为就绪
                // 1) 同时存在 用户名 + 密码
                // 2) 同时存在 用户名 + 登录按钮
                // 3) 同时存在 密码 + 登录按钮
                // 4) 仅有密码（不少页面默认聚焦用户名，密码已渲染）
                if ((u && p) || (u && b) || (p && b) || p) {
                    return true;
                }
            }
            await page.waitForTimeout(250);
        }
        return false;
    }

    // 在指定 frame 内按选择器数组查找第一个命中的元素
    async _findFirst(frame, selectors) {
        for (const s of selectors) {
            try {
                const el = await frame.$(s);
                if (el) return el;
            } catch (_) {}
        }
        return null;
    }
}

module.exports = EmailPlatformAutofill;