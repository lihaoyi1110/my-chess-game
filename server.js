const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(express.static(__dirname));

let players = [];

io.on('connection', (socket) => {
    console.log("玩家连接");

    if (players.length < 2) {
        players.push(socket.id);
        socket.emit('playerNumber', players.length);

        if (players.length === 2) {
            io.emit('gameStart');
        }
    }

    socket.on('boardUpdate', (data) => {
        socket.broadcast.emit('opponentMove', data);
    });

    socket.on('disconnect', () => {
        players = [];
    });
});

server.listen(3000, () => {
// 启动
  console.log(`✅ 服务器启动成功！`);
  console.log(`👉 请在浏览器打开: http://localhost:3000`);
});