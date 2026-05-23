// 1. 初始化 Socket（兼容单机/联机）
let socket;
try { socket = io(); } catch (e) { console.log("单机模式运行中"); }

let myPlayerNumber = 0;
let gameMode = '';
let isAIMode = false; // 新增这一行

// 你的官方固定积分
let redScore = 60;
let blackScore = 60;

let boardState = [];
let selectedIndex = null;
let currentPlayer = 0;
let timeLeft = 10;
let gameRunning = false;
let timerInterval;

// ========== 你定稿的【固定规则参数】==========
const SCORE_RULE = {
    '帅': 30, '将': 30,
    '仕': 10, '士': 10,
    '相': 5, '象': 5,
    '车': 5,
    '马': 5,
    '炮': 5,
    '兵': 2, '卒': 2
};
const POWER_RULE = {
    '帅': 7, '将': 7,
    '仕': 6, '士': 6,
    '相': 5, '象': 5,
    '车': 4,
    '马': 3,
    '炮': 2,
    '兵': 1, '卒': 1
};
// ==========================================

// 2. 页面加载完成绑定按钮
document.addEventListener('DOMContentLoaded', () => {
    // 等待页面完全加载后再绑定
    setTimeout(() => {
        let singleBtn = document.getElementById('btn-single');
        let aiBtn = document.getElementById('btn-ai');
        let multiBtn = document.getElementById('btn-multi');
        
        if (singleBtn) {
            singleBtn.onclick = () => {
                console.log("点击了双人对战");
                setMode('single');
            };
        }
        if (aiBtn) {
            aiBtn.onclick = () => {
                console.log("点击了人机对战");
                setMode('ai');
            };
        }
        if (multiBtn) {
            multiBtn.onclick = () => {
                console.log("点击了联机对战");
                setMode('multi');
            };
        }
    }, 100);
});

// 联机监听
if (socket) {
    socket.on('playerNumber', (num) => {
        myPlayerNumber = num;
    });

    socket.on('gameStart', () => {
        const overlay = document.getElementById('overlay');
        if (overlay) overlay.style.display = 'none';
        gameMode = 'multi';
        gameRunning = true;
        initGame();
        // 开局初始化光圈
updateBoardLight();
    });

    socket.on('opponentMove', (data) => {
        applyRemoteMove(data);
    });
}

function setMode(mode) {
    console.log("设置模式:", mode);
    gameMode = mode;
    isAIMode = (mode === 'ai');
    console.log("isAIMode:", isAIMode);
    
    if (mode === 'multi') {
        let msgDom = document.getElementById('msg');
        if (msgDom) msgDom.innerText = "等待对方加入...";
    } else {
        startGame();
    }
}

function startGame() {
    let overlay = document.getElementById('overlay');
    if (overlay) overlay.style.display = 'none';
    gameRunning = true;
    initGame();
}

// 再来一局
function restartGame() {
    redScore = 60;
    blackScore = 60;
    currentPlayer = 0;
    timeLeft = 10;
    selectedIndex = null;
    gameRunning = true;

    document.getElementById("endOverlay").style.display = "none";
    initGame();
}

function initGame() {
    const pieces = [
        '红帅', '红仕', '红仕', '红相', '红相', '红车', '红车', '红马', '红马', '红炮', '红炮', '红兵', '红兵', '红兵', '红兵', '红兵',
        '黑将', '黑士', '黑士', '黑象', '黑象', '黑车', '黑车', '黑马', '黑马', '黑炮', '黑炮', '黑卒', '黑卒', '黑卒', '黑卒', '黑卒'
    ];
    boardState = pieces.sort(() => Math.random() - 0.5).map(name => ({
        name,
        team: name.startsWith('红') ? 0 : 1,
        flipped: false
    }));

    currentPlayer = 0;
    redScore = 60;
    blackScore = 60;
    selectedIndex = null;

    updateStatus();
    startTimer();
    render();
    // 开局初始化光圈
updateBoardLight();
}

function startTimer() {
    clearInterval(timerInterval);
    timeLeft = 10;
    timerInterval = setInterval(() => {
        if (!gameRunning) return;
        timeLeft--;
        if (timeLeft < 0) {
            completeTurn();
            return;
        }
        updateStatus();
    }, 1000);
}

function updateStatus() {
    let turnDom = document.getElementById('turn');
    let statusDom = document.getElementById('status');
    if (turnDom) turnDom.innerText = (currentPlayer === 0 ? "红方" : "黑方");
    if (statusDom) {
        statusDom.innerHTML = `红方积分: ${redScore} | 黑方积分: ${blackScore} | 回合: ${currentPlayer === 0 ? "红" : "黑"} | 时间: ${timeLeft}s`;
    }
      // 新增：更新棋盘光圈
    updateBoardLight();
}

// 炮隔一子跳吃
function canCannonJump(fromIdx, toIdx) {
    let r1 = Math.floor(fromIdx / 8), c1 = fromIdx % 8;
    let r2 = Math.floor(toIdx / 8), c2 = toIdx % 8;
    if (r1 !== r2 && c1 !== c2) return false;

    let step = r1 === r2 ? (c2 > c1 ? 1 : -1) : (toIdx > fromIdx ? 8 : -8);
    let count = 0, now = fromIdx + step;
    while (now !== toIdx) {
        if (now < 0 || now >= 32) return false; // 防止越界
        if (boardState[now].name !== "") count++;
        now += step;
    }
    return count === 1;
}

// 核心点击
function handleCellClick(index, isAICall = false) {
    if (!gameRunning) return;

    // 人机模式：黑方回合禁止玩家点击
    if (isAIMode && !isAICall && currentPlayer === 1) return;

    // 联机模式权限
    if (gameMode === 'multi' && myPlayerNumber !== 0) {
        if (currentPlayer !== (myPlayerNumber - 1)) return;
    }

    let item = boardState[index];

    // 翻暗子
    if (!item.flipped) {
        if (selectedIndex !== null) {
            let fromName = boardState[selectedIndex].name.replace(/红|黑/g, '');
            if (fromName !== "炮") {
                selectedIndex = null;
                render();
                return;
            }
            if (!canCannonJump(selectedIndex, index)) {
                selectedIndex = null;
                render();
                return;
            }
        }
        item.flipped = true;

        if (gameMode === 'multi') {
            socket.emit('boardUpdate', {
                type: 'flip',
                index: index,
                board: boardState,
                redScore,
                blackScore
            });
        }

        checkWinCondition();
        completeTurn();
        render();
        return;
    }

    // 选中己方棋子
    if (item.flipped && item.team === currentPlayer) {
        let pureName = item.name.replace(/红|黑/g, '');
       
        selectedIndex = (selectedIndex === index) ? null : index;
        render();
        return;
    }

    // 走子吃子
    if (selectedIndex !== null) {
         const from = boardState[selectedIndex];
        const to = boardState[index];
        const fromPure = from.name.replace(/红|黑/g, '');
        const toPure = to.name.replace(/红|黑/g, '');
        
        const diff = Math.abs(selectedIndex - index);
        // 相邻判断：同行差1 或 同列差8
        const sameRow = Math.floor(selectedIndex / 8) === Math.floor(index / 8);
        const isNeighbor = (diff === 1 && sameRow) || diff === 8;

        let canMove = false;
        let isPaoEat = false;

        if (fromPure === "炮") {
            if (isNeighbor && to.name === "") {
                canMove = true;
            } else if (canCannonJump(selectedIndex, index) && to.flipped && from.team !== to.team) {
                canMove = true;
                isPaoEat = true;
            }
        } else {
            if (isNeighbor) canMove = true;
        }

        if (!canMove) {
            selectedIndex = null;
            render();
            if (isAICall) completeTurn();
            return;
        }

        // 兵/卒吃帅/将的特殊规则
        if (toPure === '帅' || toPure === '将') {
            const canKillGeneral = (fromPure === '兵' || fromPure === '卒') || isPaoEat;
            if (!canKillGeneral) {
                selectedIndex = null;
                render();
                if (isAICall) completeTurn();
                return;
            }
        }

        // 移动
        if (to.name === '') {
            boardState[index] = { ...from, flipped: true };
            boardState[selectedIndex] = { name: '', team: -1, flipped: true };
        }
        // 吃子
        else if (to.flipped && from.team !== to.team) {
            let isWin = false, isDraw = false;

            if (((fromPure === '兵' || fromPure === '卒') && (toPure === '帅' || toPure === '将')) || isPaoEat) {
                isWin = true;
            } else if (POWER_RULE[fromPure] === POWER_RULE[toPure]) {
                isDraw = true;
            } else if (POWER_RULE[fromPure] > POWER_RULE[toPure]) {
                isWin = true;
            }

            if (isWin) {
                let cut = SCORE_RULE[toPure];
                if (from.team === 0) blackScore -= cut;
                else redScore -= cut;
                boardState[index] = { ...from };
                boardState[selectedIndex] = { name: '', team: -1, flipped: true };
            } else if (isDraw) {
                let cutA = SCORE_RULE[fromPure];
                let cutB = SCORE_RULE[toPure];
                redScore -= cutA;
                blackScore -= cutB;
                boardState[index] = { name: '', team: -1, flipped: true };
                boardState[selectedIndex] = { name: '', team: -1, flipped: true };
            } else { // 攻击失败，被反吃
                let cut = SCORE_RULE[fromPure];
                if (from.team === 0) redScore -= cut;
                else blackScore -= cut;
                boardState[selectedIndex] = { name: '', team: -1, flipped: true };
            }
        }

        if (gameMode === 'multi') {
            socket.emit('boardUpdate', {
                type: 'move',
                board: boardState,
                redScore,
                blackScore
            });
        }

        selectedIndex = null;
        checkWinCondition();
        completeTurn();
        render();
    }
}

function checkWinCondition() {
    if (redScore <= 0) { endGame("黑方"); return; }
    if (blackScore <= 0) { endGame("红方"); return; }

    let redAlive = boardState.filter(p => p.name.startsWith('红')).length;
    let blackAlive = boardState.filter(p => p.name.startsWith('黑')).length;

    if (redAlive === 0) endGame("黑方");
    if (blackAlive === 0) endGame("红方");
}

// 游戏结束弹窗
function endGame(winner) {
    gameRunning = false;
    clearInterval(timerInterval);

    let endBox = document.getElementById("endOverlay");
    let endText = document.getElementById("endWinnerText");
    endText.innerText = winner + " 获胜！";
    endBox.style.display = "flex";
}

function applyRemoteMove(data) {
    if (data.board) {
        boardState = JSON.parse(JSON.stringify(data.board));
    }
    if (data.type === 'flip') {
        boardState[data.index].flipped = true;
    }

    redScore = data.redScore;
    blackScore = data.blackScore;

    checkWinCondition();
    completeTurn();
    render();
}

function completeTurn() {
    currentPlayer = 1 - currentPlayer;
    timeLeft = 10;
    startTimer(); // 🔴 新增这一行：每次回合切换重启计时器
    updateStatus();
    render();
}

function render() {
    const boardElement = document.getElementById('game-board');
    if (!boardElement) return;
    boardElement.innerHTML = '';
    boardState.forEach((item, index) => {
        const cell = document.createElement('div');
        // ✅ 修复空白格：空的位置加 empty 类
        const emptyClass = (item.name === '') ? 'empty' : '';
        
        cell.className = `cell ${emptyClass} ${item.flipped ? 'flipped' : 'hidden'} ${selectedIndex === index ? 'selected' : ''}`;
        cell.innerText = item.flipped ? item.name.replace(/红|黑/g, '') : '';
        if (item.flipped) cell.style.color = (item.team === 0) ? 'red' : 'black';
        cell.onclick = () => handleCellClick(index);
        boardElement.appendChild(cell);
    });
}
// 统一控制棋盘光圈效果
function updateBoardLight(){
    let board = document.getElementById('game-board');
    board.classList.remove('board-red-light','board-black-light','board-normal');

    // 单机/人机模式：跟着回合变颜色
    if(gameMode === 'single' || gameMode === 'ai'){ // 加了|| gameMode === 'ai'
        if(currentPlayer === 0){
            board.classList.add('board-red-light');
        }else{
            board.classList.add('board-black-light');
        }
    }
    // 联机模式：固定自己阵营颜色
    else if(gameMode === 'multi'){
        if(myPlayerNumber === 1){
            board.classList.add('board-red-light');
        }else if(myPlayerNumber === 2){
            board.classList.add('board-black-light');
        }
    }
}
// 🔴 保存原始completeTurn函数
const originalCompleteTurn = completeTurn;

// 🔴 重写completeTurn，人机模式用独立逻辑
completeTurn = function() {
    // 双人/联机模式：用你原始的正常逻辑
    if (!isAIMode) {
        originalCompleteTurn();
        return;
    }
    
    // 人机模式：自己的独立逻辑
    currentPlayer = 1 - currentPlayer;
    timeLeft = 10;
    startTimer();
    updateStatus();
    selectedIndex = null;
    render();
    updateBoardLight();

    // 轮到黑方触发AI
    if (currentPlayer === 1 && gameRunning) {
        setTimeout(aiAutoPlay, 1000);
    }
}

// 🔴 纯AI函数，完全独立，不调用任何玩家代码
function aiAutoPlay() {
    if (!gameRunning || currentPlayer !== 1 || !isAIMode) return;

    let aiTimer = setTimeout(() => {
        if (currentPlayer === 1 && gameRunning) {
            console.log("AI 超时，强制切换回合");
            completeTurn();
        }
    }, 5000);

    try {
        let hiddenCells = [];
        let myPieces = [];
        let enemyPieces = [];

        for (let i = 0; i < boardState.length; i++) {
            const piece = boardState[i];
            if (!piece.flipped) {
                hiddenCells.push(i);
            } else if (piece.team === 1 && piece.name !== '') {
                let pureName = piece.name.replace(/黑/g, '');
                if (pureName === '将') continue;
                myPieces.push({
                    index: i,
                    name: pureName,
                    power: POWER_RULE[pureName]
                });
            } else if (piece.team === 0 && piece.name !== '') {
                enemyPieces.push({
                    index: i,
                    name: piece.name.replace(/红/g, ''),
                    power: POWER_RULE[piece.name.replace(/红/g, '')],
                    score: SCORE_RULE[piece.name.replace(/红/g, '')]
                });
            }
        }

        // 1. 优先吃子
        let bestEat = null;
        let maxScore = 0;

        for (let my of myPieces) {
            for (let enemy of enemyPieces) {
                const diff = Math.abs(my.index - enemy.index);
                const sameRow = Math.floor(my.index / 8) === Math.floor(enemy.index / 8);
                const isNeighbor = (diff === 1 && sameRow) || diff === 8;

                let canEat = false;
                if (my.name === '炮') {
                    canEat = canCannonJump(my.index, enemy.index);
                } else if (enemy.name === '帅' || enemy.name === '将') {
                    // ✅ 卒必须相邻才能吃帅/将，炮必须隔子跳吃
                    canEat = (my.name === '卒' && isNeighbor) || (my.name === '炮' && canCannonJump(my.index, enemy.index));
                } else {
                    canEat = isNeighbor && my.power >= enemy.power;
                }

                if (canEat && enemy.score > maxScore) {
                    maxScore = enemy.score;
                    bestEat = {
                        from: my.index,
                        to: enemy.index
                    };
                }
            }
        }

        if (bestEat !== null) {
            selectedIndex = bestEat.from;
            render();
            setTimeout(() => {
                clearTimeout(aiTimer);
                handleCellClick(bestEat.to, true);
            }, 300);
            return;
        }

        // 2. 翻暗子
        if (hiddenCells.length > 0 && Math.random() < 0.85) {
            let randomIndex = hiddenCells[Math.floor(Math.random() * hiddenCells.length)];
            clearTimeout(aiTimer);
            handleCellClick(randomIndex, true);
            return;
        }

        // 3. 走棋
        if (myPieces.length === 0) {
            if (hiddenCells.length > 0) {
                let randomIndex = hiddenCells[Math.floor(Math.random() * hiddenCells.length)];
                clearTimeout(aiTimer);
                handleCellClick(randomIndex, true);
            } else {
                clearTimeout(aiTimer);
                completeTurn();
            }
            return;
        }

        let randomMy = myPieces[Math.floor(Math.random() * myPieces.length)];
        let fromIndex = randomMy.index;
        let validMoves = [];

        const directions = [-1, 1, -8, 8];
        for (let dir of directions) {
            let targetIndex = fromIndex + dir;
            if (targetIndex < 0 || targetIndex >= 32) continue;
            if (dir === -1 || dir === 1) {
                if (Math.floor(fromIndex / 8) !== Math.floor(targetIndex / 8)) continue;
            }
            if (boardState[targetIndex].name === '') {
                validMoves.push(targetIndex);
            }
        }

        if (validMoves.length > 0) {
            let toIndex = validMoves[Math.floor(Math.random() * validMoves.length)];
            selectedIndex = fromIndex;
            render();
            setTimeout(() => {
                clearTimeout(aiTimer);
                handleCellClick(toIndex, true);
            }, 300);
        } else {
            if (hiddenCells.length > 0) {
                let randomIndex = hiddenCells[Math.floor(Math.random() * hiddenCells.length)];
                clearTimeout(aiTimer);
                handleCellClick(randomIndex, true);
            } else {
                clearTimeout(aiTimer);
                completeTurn();
            }
        }
    } catch (err) {
        console.error("AI 出错:", err);
        clearTimeout(aiTimer);
        completeTurn();
    }
}