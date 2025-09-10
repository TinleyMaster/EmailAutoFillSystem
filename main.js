require('dotenv').config();
const { app, BrowserWindow, dialog } = require('electron');
const path = require('path');

// 设置默认端口
let globalPort = process.env.PORT || 36886;

function createWindow() {
    const mainWindow = new BrowserWindow({
        width: 1200,
        height: 800,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true
        }
    });

    // 从server模块导入
    const { app: expressApp, findAvailablePort } = require('./server');
    
    // 查找可用端口并启动服务器
    findAvailablePort(globalPort).then(availablePort => {
        globalPort = availablePort;
        const server = expressApp.listen(globalPort, () => {
            console.log(`服务器运行在端口 ${globalPort}`);
            mainWindow.loadURL(`http://localhost:${globalPort}`);
        });
        
        // 优雅关闭处理
        app.on('before-quit', () => {
            server.close();
        });
    }).catch(error => {
        console.error('启动服务器失败:', error);
        dialog.showErrorBox('启动错误', `无法启动服务器: ${error.message}`);
    });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
    }
});