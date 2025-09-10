const sql = require('mssql');
const crypto = require('crypto');
require('dotenv').config();

// 数据库配置 - 使用环境变量
const config = {
    server: process.env.DB_SERVER || '47.57.188.218',
    database: process.env.DB_NAME || 'HKExcelData',
    user: process.env.DB_USER || 'sa',
    password: process.env.DB_PASSWORD || 'Aa123456',
    options: {
        encrypt: false,
        trustServerCertificate: true
    },
    pool: {
        max: 10,
        min: 0,
        idleTimeoutMillis: 30000
    }
};

let pool = null;

async function initDatabase() {
    try {
        if (!pool) {
            pool = await sql.connect(config);
        }
        console.log('数据库连接成功！');
        return pool;
    } catch (err) {
        console.error('数据库连接失败:', err);
        throw err;
    }
}

// 获取所有邮件用户
async function getEmailUsers() {
    try {
        const connectionPool = await initDatabase();
        const result = await connectionPool.request().query(`SELECT Id,UserName,Email,EmailPassword FROM SysUser WHERE Email IS NOT NULL AND Email <> ''`);
        return result.recordset;
    } catch (err) {
        console.error('查询邮件用户失败:', err);
        throw err;
    }
}

// 根据ID获取特定邮件用户
async function getEmailUserById(id) {
    try {
        const pool = await initDatabase();
        const result = await pool.request()
            .input('id', sql.BigInt, id)
            .query(`
                SELECT 
                    Id,
                    UserName,
                    Email,
                    EmailPassword,
                    BaseCreateTime,
                    BaseModifyTime
                FROM SysUser 
                WHERE Id = @id AND BaseIsDelete = 0
            `);
        
        if (result.recordset.length === 0) {
            throw new Error(`未找到ID为 ${id} 的邮件用户`);
        }
        
        return result.recordset[0];
    } catch (error) {
        console.error('查询邮件用户失败:', error.message);
        throw error;
    }
}

// 生成密码哈希
// 生成密码哈希 - 使用正确的双重MD5算法
function hashPassword(password, salt) {
    // 先对密码进行MD5哈希，然后与盐值组合再次MD5哈希
    const firstHash = crypto.createHash('md5').update(password).digest('hex');
    const finalHash = crypto.createHash('md5').update(firstHash + salt).digest('hex');
    return finalHash;
}

// 根据用户名获取邮件用户（用于登录验证）
async function getEmailUserByCredentials(username, password) {
    try {
        // 确保获取到连接池
        const connectionPool = await initDatabase();
        
        // 首先根据用户名获取用户信息（包括盐值和LimitedIP）
        const userResult = await connectionPool.request()
            .input('username', sql.NVarChar, username)
            .query(`
                SELECT 
                    Id,
                    UserName,
                    Password,
                    Salt,
                    Email,
                    EmailPassword,
                    LimitedIP,
                    BaseCreateTime,
                    BaseModifyTime
                FROM sysuser 
                WHERE UserName = @username 
                AND BaseIsDelete = 0
            `);
        
        if (userResult.recordset.length === 0) {
            throw new Error('用户名不存在');
        }
        
        const user = userResult.recordset[0];
        
        // 使用正确的双重MD5算法验证密码
        const hashedPassword = hashPassword(password, user.Salt);
        
        // 比较哈希后的密码
        if (hashedPassword !== user.Password) {
            throw new Error('密码错误');
        }
        
        console.log('✓ 用户登录成功:', user.UserName);
        if (user.LimitedIP) {
            console.log('✓ 用户限制IP:', user.LimitedIP);
        }
        return user;
    } catch (error) {
        console.error('用户登录失败:', error.message);
        throw error;
    }
}

// 关闭数据库连接
async function closeDatabase() {
    try {
        if (pool) {
            await pool.close();
            pool = null;
            console.log('数据库连接已关闭');
        }
    } catch (error) {
        console.error('关闭数据库连接失败:', error.message);
    }
}

// 测试数据库连接
async function testConnection() {
    try {
        console.log('测试数据库连接...');
        const users = await getEmailUsers();
        console.log('连接测试成功！');
        console.log('邮件用户列表:');
        users.forEach((user, index) => {
            console.log(`${index + 1}. ID: ${user.Id}, 用户名: ${user.UserName}, 邮箱: ${user.Email}`);
        });
        return true;
    } catch (error) {
        console.error('连接测试失败:', error.message);
        return false;
    }
}

// 根据用户ID获取用户绑定的邮箱列表
async function getUserEmailAccounts(userId) {
    try {
        const connectionPool = await initDatabase();
        const result = await connectionPool.request()
            .input('userid', sql.BigInt, userId)
            .query(`SELECT Email, EmailPassword FROM SysEmailAccount WHERE UserId = @userid`);
        return result.recordset;
    } catch (err) {
        console.error('查询用户邮箱列表失败:', err);
        throw err;
    }
}

// 在文件末尾添加测试
async function runTest() {
    try {
        await testConnection();
        console.log('连接成功');
    } catch (err) {
        console.error('测试失败:', err);
    }
}
runTest();

module.exports = {
    initDatabase,
    getEmailUsers,
    getEmailUserById,
    getEmailUserByCredentials,
    getUserEmailAccounts,  // 添加新的导出函数
    closeDatabase,
    testConnection
};