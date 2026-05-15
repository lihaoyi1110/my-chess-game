const pieces = [
    '帅', '仕', '仕', '相', '相', '车', '车', '马', '马', '炮', '炮', '兵', '兵', '兵', '兵', '兵',
    '将', '士', '士', '象', '象', '车', '车', '马', '马', '炮', '炮', '卒', '卒', '卒', '卒', '卒'
];

// 定义红方棋子集合
const redPieces = ['帅', '仕', '相', '车', '马', '炮', '兵'];

function shuffle(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
}

const boardElement = document.getElementById('game-board');
const shuffledPieces = shuffle([...pieces]);

shuffledPieces.forEach((name) => {
    const cell = document.createElement('div');
    cell.className = 'cell';
    cell.innerText = '?';
    
    cell.onclick = () => {
        if (cell.innerText === '?') {
            cell.innerText = name;
            cell.style.backgroundColor = '#fff'; // 翻开后背景变白
            // 如果是红方棋子，字体变红；否则为黑色
            cell.style.color = redPieces.includes(name) ? 'red' : 'black';
            cell.style.fontWeight = 'bold';
        }
    };
    boardElement.appendChild(cell);
});
