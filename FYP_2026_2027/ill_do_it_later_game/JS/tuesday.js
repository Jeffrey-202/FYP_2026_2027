const canvas = document.getElementById("monday");
const ctx = canvas.getContext("2d");
const GAME_W = 320;
const GAME_H = 192;
const SCALE = 3;

canvas.width = GAME_W * SCALE;
canvas.height = GAME_H * SCALE;
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
ctx.imageSmoothingEnabled = false;

// SETTINGS


const DEADLINE_TIME = 12;
const START_TIME = 9;

const RUBBISH_TARGET = 50;
const TV_ROUND_MS = 15000;
const TV_ROUND_MINUTES = 30;
const TV_MAX_ON_SCREEN = 9;
const TV_SPAWN_MS = 650;

const QUESTION_TIME = 10000;
const QUIZ_COST_MINUTES = 30;
const SLEEP_MINUTES = 30;

const TIME_STEP_MS = 10000;
const TIME_STEP_MINUTES = 20;

const NEXT_PAGE = "wednesday.html";
const TUTORIAL_PAGE = "tutorial-tuesday.html";

const ROOM_TOP = 55;


// LOAD IMAGES


function loadGameImage(path) {
    const image = new Image();
    image.loaded = false;
    image.onload = function () { image.loaded = true; };
    image.onerror = function () {
        image.loaded = false;
        console.log(path + " not found - using canvas placeholder.");
    };
    image.src = path;
    return image;
}

const bedImage = loadGameImage("Img/bed.png");
const deskImage = loadGameImage("Img/computer.png");
const tvImage = loadGameImage("Img/tv.png");

const rubbishImages = [
    loadGameImage("Img/clothes.png"),
    loadGameImage("Img/sweetwrapper.png"),
    loadGameImage("Img/crispswrapper.png"),
    loadGameImage("Img/waterbottle.png")
];


// GAME STATE


let gameState = "bedroom";
let paused = false;
let currentTime = START_TIME;

let rubbishCleaned = 0;
let tvRounds = 0;
let tvBest = 0;
let triviaRuns = 0;

let statusMessage = "";
let statusMessageEnd = 0;

const bubble = { text: "", end: 0, thought: false };


// PLAYER


const player = {
    x: 145,
    y: 145,
    width: 12,
    height: 16,
    speed: 2,
    color: "#3d7cff",
    sleeping: false
};


// FURNITURE


const furniture = [
    {
        name: "bed",
        image: bedImage,
        x: 12, y: 100, width: 100, height: 48,
        color: "#8c6045",
        interactive: true,
        prompt: "E - Sleep for 30 minutes"
    },
    {
        name: "computer",
        image: deskImage,
        x: 136, y: 8, width: 48, height: 50,
        color: "#74513a",
        interactive: false
    },
    {
        name: "television",
        image: tvImage,
        x: 250, y: 101, width: 60, height: 57,
        color: "#333333",
        interactive: false
    }
];


// KEYBOARD


const keys = {};

document.addEventListener("keydown", function (event) {

    const key = event.key.toLowerCase();
    keys[key] = true;

    if (
        key.startsWith("arrow") ||
        ["w", "a", "s", "d", "e", "1", "2", "3", "4", " "].includes(key)
    ) {
        event.preventDefault();
    }

    if (gameState === "start") {
        if (key === "enter" || key === " ") startGame();
        if (key === "n") startWholeGameAgain();
        if (key === "t") openTutorial();
        return;
    }

    if (gameState === "deadlineMissed") {
        if (key === "enter") startGame(true);
        return;
    }

    if (gameState === "dayComplete") {
        if (key === "enter" || key === " ") goToNextDay();
        return;
    }

    if (key === "p" || key === "escape") {
        event.preventDefault();
        if (paused) resumeGame(); else pauseGame();
        return;
    }

    if (paused || event.repeat) return;

    if (gameState === "bedroom") {

        if (key === "e") interact();

        else if (key === " " && player.sleeping) wakeUp();

        else if (!player.sleeping && notif) {
            if (key === "r") replyToText();
            else if (key === "x") ignoreText();
        }
    }

    else if (gameState === "quiz") {
        if (key === "1") answerQuiz(0);
        else if (key === "2") answerQuiz(1);
        else if (key === "3") answerQuiz(2);
        else if (key === "4") answerQuiz(3);
    }
});

document.addEventListener("keyup", function (event) {
    keys[event.key.toLowerCase()] = false;
});

window.addEventListener("blur", function () {
    for (const key in keys) keys[key] = false;

    if (gameState === "bedroom") {
        pauseGame();
    }
});


// COLLISION / MOUSE HELPERS


function isColliding(a, b) {
    return (
        a.x < b.x + b.width &&
        a.x + a.width > b.x &&
        a.y < b.y + b.height &&
        a.y + a.height > b.y
    );
}

function getMousePosition(event) {
    const rect = canvas.getBoundingClientRect();
    return {
        x: (event.clientX - rect.left) * GAME_W / rect.width,
        y: (event.clientY - rect.top) * GAME_H / rect.height
    };
}

function pointInRect(point, rectangle) {
    return (
        point.x >= rectangle.x &&
        point.x <= rectangle.x + rectangle.width &&
        point.y >= rectangle.y &&
        point.y <= rectangle.y + rectangle.height
    );
}

// MOVEMENT


function movePlayer() {

    if (gameState !== "bedroom" || paused || player.sleeping) return;

    let dx = 0;
    let dy = 0;

    if (keys["w"] || keys["arrowup"]) dy -= 1;
    if (keys["s"] || keys["arrowdown"]) dy += 1;
    if (keys["a"] || keys["arrowleft"]) dx -= 1;
    if (keys["d"] || keys["arrowright"]) dx += 1;

    if (dx !== 0 && dy !== 0) {
        dx *= Math.SQRT1_2;
        dy *= Math.SQRT1_2;
    }

    const oldX = player.x;
    player.x += dx * player.speed;
    player.x = Math.max(0, Math.min(player.x, GAME_W - player.width));

    for (const item of furniture) {
        if (isColliding(player, item)) {
            player.x = oldX;
            break;
        }
    }

    const oldY = player.y;
    player.y += dy * player.speed;
    player.y = Math.max(ROOM_TOP, Math.min(player.y, GAME_H - player.height));

    for (const item of furniture) {
        if (isColliding(player, item)) {
            player.y = oldY;
            break;
        }
    }
}


// INTERACTION


function isNearObject(playerObject, furnitureObject, distance = 12) {

    const area = {
        x: furnitureObject.x - distance,
        y: furnitureObject.y - distance,
        width: furnitureObject.width + distance * 2,
        height: furnitureObject.height + distance * 2
    };

    return isColliding(playerObject, area);
}

function getNearbyObject() {

    let nearestObject = null;
    let nearestDistance = Infinity;

    for (const item of furniture) {

        if (!item.interactive || !isNearObject(player, item)) continue;

        const distance = Math.hypot(
            (player.x + player.width / 2) - (item.x + item.width / 2),
            (player.y + player.height / 2) - (item.y + item.height / 2)
        );

        if (distance < nearestDistance) {
            nearestDistance = distance;
            nearestObject = item;
        }
    }

    return nearestObject;
}

function interact() {

    if (paused) return;

    if (player.sleeping) {
        wakeUp();
        return;
    }

    const object = getNearbyObject();
    if (!object) return;

    if (object.name === "bed") sleep();
}


// TIME

function addMinutes(minutes) {
    currentTime = Math.round(currentTime * 60 + minutes) / 60;
}

function formatTime(time) {

    const totalMinutes = Math.round(time * 60);
    const hour = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    const period = hour >= 12 ? "PM" : "AM";

    let displayHour = hour % 12;
    if (displayHour === 0) displayHour = 12;

    return displayHour + ":" + String(minutes).padStart(2, "0") + " " + period;
}

function roomIsClean() {
    return rubbishCleaned >= RUBBISH_TARGET;
}

function checkDeadline() {

    if (currentTime < DEADLINE_TIME) return false;

    if (gameState === "dayComplete" || gameState === "deadlineMissed") return true;

    gameState = roomIsClean() ? "dayComplete" : "deadlineMissed";
    saveGame();
    return true;
}

function showStatus(message) {
    say(message, 1800);
}


// BED / SLEEP


function sleep() {

    if (checkDeadline()) return;

    addMinutes(SLEEP_MINUTES);
    showStatus("You slept for 30 minutes.");
    checkDeadline();
}

function wakeUp() {
    player.sleeping = false;
    player.x = 50;
    player.y = 150;
    say("Ugh... my room is a tip. Clean it before 12:00!", 3500);
}

// ============================================================
// TRIVIA
// ============================================================

const questionBank = [
    { question: "Which animal sleeps up to 20 hours a day?", answers: ["Koala", "Cheetah", "Horse", "Dolphin"], correct: "Koala" },
    { question: "How many hearts does an octopus have?", answers: ["3", "1", "2", "8"], correct: "3" },
    { question: "What is a group of crows called?", answers: ["A murder", "A parade", "A choir", "A gang"], correct: "A murder" },
    { question: "What is the main ingredient in guacamole?", answers: ["Avocado", "Lime", "Tomato", "Onion"], correct: "Avocado" },
    { question: "Which hedgehog collects golden rings?", answers: ["Sonic", "Shadow", "Knuckles", "Tails"], correct: "Sonic" },
    { question: "What colour is Pac-Man?", answers: ["Yellow", "Red", "Blue", "Green"], correct: "Yellow" },
    { question: "What is Mario's brother called?", answers: ["Luigi", "Wario", "Toad", "Yoshi"], correct: "Luigi" },
    { question: "What do you call a baby kangaroo?", answers: ["Joey", "Cub", "Kit", "Pup"], correct: "Joey" },
    { question: "What do pandas mostly eat?", answers: ["Bamboo", "Fish", "Berries", "Honey"], correct: "Bamboo" },
    { question: "How many strings does a standard guitar have?", answers: ["6", "4", "5", "8"], correct: "6" },
    { question: "What is the fastest land animal?", answers: ["Cheetah", "Lion", "Horse", "Greyhound"], correct: "Cheetah" },
    { question: "How many colours are in a rainbow?", answers: ["7", "5", "6", "8"], correct: "7" },
    { question: "Which sea animal has eight arms?", answers: ["Octopus", "Squid", "Starfish", "Jellyfish"], correct: "Octopus" },
    { question: "What do bees make?", answers: ["Honey", "Jam", "Syrup", "Butter"], correct: "Honey" },
    { question: "Which of these birds can't fly?", answers: ["Penguin", "Eagle", "Owl", "Parrot"], correct: "Penguin" },
    { question: "What is the tallest animal?", answers: ["Giraffe", "Elephant", "Ostrich", "Moose"], correct: "Giraffe" },
    { question: "Which food is traditionally wrapped in seaweed?", answers: ["Sushi", "Pizza", "Tacos", "Pasta"], correct: "Sushi" },
    { question: "How many players are on the pitch for one football team?", answers: ["11", "9", "10", "12"], correct: "11" },
    { question: "What is Spider-Man's first name?", answers: ["Peter", "Miles", "Tony", "Bruce"], correct: "Peter" },
    { question: "Which fruit is a Minion's favourite?", answers: ["Banana", "Apple", "Grape", "Mango"], correct: "Banana" }
];

function shuffleArray(array) {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const temp = shuffled[i];
        shuffled[i] = shuffled[j];
        shuffled[j] = temp;
    }
    return shuffled;
}

let quizQuestions = [];
let currentQuestion = 0;
let correctAnswers = 0;
let wrongAnswers = 0;
let quizElapsed = 0;
let quizButtons = [];

let quizAgainButton = null;
let quizBackButton = null;

function startQuiz() {

    if (checkDeadline()) return;

    quizQuestions = shuffleArray(questionBank).slice(0, 5).map(function (q) {
        return {
            question: q.question,
            correct: q.correct,
            answers: shuffleArray(q.answers)
        };
    });

    currentQuestion = 0;
    correctAnswers = 0;
    wrongAnswers = 0;
    quizElapsed = 0;

    gameState = "quiz";
}

function submitAnswer(answerIndex) {

    if (gameState !== "quiz") return;

    const question = quizQuestions[currentQuestion];

    if (answerIndex >= 0 && question.answers[answerIndex] === question.correct) {
        correctAnswers++;
    } else {
        wrongAnswers++;
    }

    currentQuestion++;
    quizElapsed = 0;

    if (currentQuestion >= quizQuestions.length) finishQuiz();
}

function answerQuiz(answerIndex) {
    if (paused) return;
    submitAnswer(answerIndex);
}

function finishQuiz() {

    triviaRuns++;
    addMinutes(QUIZ_COST_MINUTES);

    if (checkDeadline()) return;

    gameState = "quizResult";
}


// TV MINI GAME


let tvScore = 0;
let tvElapsed = 0;
let tvSpawnTimer = 0;

let rubbish = [];
let floaters = [];

const cleaner = { x: 150, y: 125, width: 12, height: 16, speed: 2.2 };

let tvPlayAgainButton = null;
let tvBackButton = null;

const RUBBISH_SIZE = 8;

function startTVGame() {

    if (checkDeadline()) return;

    if (roomIsClean()) {
        showStatus("The room is already spotless!");
        return;
    }

    tvScore = 0;
    tvElapsed = 0;
    tvSpawnTimer = TV_SPAWN_MS;
    rubbish = [];
    floaters = [];

    cleaner.x = 150;
    cleaner.y = 125;

    for (let i = 0; i < 6; i++) spawnRubbish();

    gameState = "tv";
}

function spawnRubbish() {

    for (let attempt = 0; attempt < 12; attempt++) {

        const piece = {
            x: Math.round(6 + Math.random() * (GAME_W - 12 - RUBBISH_SIZE)),
            y: Math.round(ROOM_TOP + 10 + Math.random() * (GAME_H - ROOM_TOP - 24 - RUBBISH_SIZE)),
            width: RUBBISH_SIZE,
            height: RUBBISH_SIZE,
            type: Math.floor(Math.random() * 4)
        };

        const keepClear = {
            x: cleaner.x - 14,
            y: cleaner.y - 18,
            width: cleaner.width + 28,
            height: cleaner.height + 28
        };

        if (isColliding(piece, keepClear)) continue;
        if (rubbish.some(function (o) { return isColliding(piece, o); })) continue;

        rubbish.push(piece);
        return;
    }
}

function moveCleaner() {

    let dx = 0;
    let dy = 0;

    if (keys["w"] || keys["arrowup"]) dy -= 1;
    if (keys["s"] || keys["arrowdown"]) dy += 1;
    if (keys["a"] || keys["arrowleft"]) dx -= 1;
    if (keys["d"] || keys["arrowright"]) dx += 1;

    if (dx !== 0 && dy !== 0) {
        dx *= Math.SQRT1_2;
        dy *= Math.SQRT1_2;
    }

    cleaner.x += dx * cleaner.speed;
    cleaner.y += dy * cleaner.speed;

    cleaner.x = Math.max(0, Math.min(cleaner.x, GAME_W - cleaner.width));
    cleaner.y = Math.max(ROOM_TOP + 6, Math.min(cleaner.y, GAME_H - cleaner.height));
}

function updateTV(dt) {

    if (gameState !== "tv" || paused) return;

    moveCleaner();

    const hitbox = {
        x: cleaner.x,
        y: cleaner.y - 9,
        width: cleaner.width,
        height: cleaner.height + 9
    };

    for (let i = rubbish.length - 1; i >= 0; i--) {
        if (isColliding(hitbox, rubbish[i])) {
            floaters.push({ x: rubbish[i].x, y: rubbish[i].y, life: 600 });
            rubbish.splice(i, 1);
            tvScore++;
            rubbishCleaned++;
        }
    }

    for (let i = floaters.length - 1; i >= 0; i--) {
        floaters[i].life -= dt;
        if (floaters[i].life <= 0) floaters.splice(i, 1);
    }

    tvElapsed += dt;

    tvSpawnTimer -= dt;
    if (tvSpawnTimer <= 0) {
        if (rubbish.length < TV_MAX_ON_SCREEN) spawnRubbish();
        tvSpawnTimer = TV_SPAWN_MS;
    }

    if (tvElapsed >= TV_ROUND_MS || roomIsClean()) finishTVRound();
}

function finishTVRound() {

    if (tvScore > tvBest) tvBest = tvScore;
    tvRounds++;

    addMinutes(TV_ROUND_MINUTES);

    if (checkDeadline()) return;

    gameState = "tvResult";
}


// RUBBISH DRAWING

function makeRoomMess() {
    let seed = 20261202;

    function rand() {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        return seed / 4294967296;
    }

    const list = [];
    const avoid = [
        { x: 0, y: 0, width: 122, height: 66 },
        ...furniture.map(f => ({
            x: f.x - 3,
            y: f.y - 3,
            width: f.width + 6,
            height: f.height + 6
        }))
    ];

    let tries = 0;

    while (list.length < RUBBISH_TARGET && tries < 20000) {
        tries++;

        const type = Math.floor(rand() * rubbishImages.length);

        const base = [
            { w: 18, h: 15 },
            { w: 20, h: 12 },
            { w: 12, h: 16 },
            { w: 8, h: 21 }
        ][type];

        const scale = 0.78 + rand() * 0.35;

        const piece = {
            x: Math.round(4 + rand() * (GAME_W - base.w * scale - 8)),
            y: Math.round(ROOM_TOP + 4 + rand() * (GAME_H - ROOM_TOP - base.h * scale - 8)),
            width: Math.round(base.w * scale),
            height: Math.round(base.h * scale),
            type,
            clicks: 0,
            requiredClicks: rand() < 0.28 ? 5 : 1,
            collected: false
        };

        if (avoid.some(a => isColliding(piece, a))) continue;
        if (list.some(o => isColliding(piece, o))) continue;

        list.push(piece);
    }

    return list;
}

const roomMess = makeRoomMess();

function drawRoomMess() {

    for (const piece of roomMess) {

        if (piece.collected) continue;

        const img = rubbishImages[piece.type];

        if (img && img.loaded) {
            ctx.save();
            ctx.imageSmoothingEnabled = true;
            ctx.drawImage(img, piece.x, piece.y, piece.width, piece.height);
            ctx.restore();
        } else {
            ctx.fillStyle = ["#73849a", "#c9c9c9", "#243b89", "#9cc7e7"][piece.type];
            ctx.fillRect(piece.x, piece.y, piece.width, piece.height);
        }

        if (piece.requiredClicks > 1) {
            ctx.fillStyle = "rgba(0,0,0,0.75)";
            ctx.fillRect(piece.x, piece.y + piece.height - 6, piece.width, 6);
            ctx.fillStyle = "#ffffff";
            ctx.font = "5px monospace";
            ctx.textAlign = "center";
            ctx.fillText(
                piece.clicks + "/5",
                piece.x + piece.width / 2,
                piece.y + piece.height - 1.5
            );
        }
    }
}

function clickRubbish(mouse) {

    for (let i = roomMess.length - 1; i >= 0; i--) {

        const piece = roomMess[i];

        if (piece.collected) continue;

        if (pointInRect(mouse, piece)) {

            piece.clicks++;

            if (piece.clicks >= piece.requiredClicks) {

                piece.collected = true;
                rubbishCleaned = Math.min(RUBBISH_TARGET, rubbishCleaned + 1);

                say("Rubbish collected! " + rubbishCleaned + "/" + RUBBISH_TARGET, 900);

                if (roomIsClean()) {
                    currentTime = Math.min(currentTime, DEADLINE_TIME - 0.001);
                    gameState = "dayComplete";
                    saveGame();
                }

            } else {
                say("Keep clicking! " + piece.clicks + "/" + piece.requiredClicks, 700);
            }

            return true;
        }
    }

    return false;
}

// TEXT MESSAGES


const TEXT_FIRST_MS = 6000;
const TEXT_MIN_MS = 9000;
const TEXT_MAX_MS = 18000;
const TEXT_SHOW_MS = 6000;
const TEXT_REPLY_MINUTES = 5;

function cleanProgress() {
    return rubbishCleaned / RUBBISH_TARGET;
}

const textMessages = [
    {
        from: "Mum",
        text: "Your room is a DISASTER. Clean it before 12!",
        reply: "Cleaning it now, I promise!",
        when: function () { return cleanProgress() < 0.5; }
    },
    {
        from: "Mum",
        text: "Wow, your room is looking so much better!",
        reply: "Thanks mum!",
        when: function () { return cleanProgress() >= 0.5; }
    },
    {
        from: "Landlord",
        text: "Room inspection today at 12:00 sharp.",
        reply: "Yes, it'll be spotless!"
    },
    {
        from: "Jake",
        text: "Bro are you online? Need a 4th for the match.",
        reply: "Can't, busy today."
    },
    {
        from: "Sophie",
        text: "Did you see the meme I sent you??",
        reply: "Haha so good"
    },
    {
        from: "Pizza Co",
        text: "Free garlic bread with any large pizza!",
        reply: "Not now, thanks."
    },
    {
        from: "Emma",
        text: "Want to hang out later?",
        reply: "Sure, text you after"
    },
    {
        from: "Alex",
        text: "Is it true you have a rubbish mountain?",
        reply: "Not for long!"
    },
    {
        from: "Dad",
        text: "Don't forget to take the bins out.",
        reply: "Will do."
    }
];

let notif = null;
let textCountdown = TEXT_FIRST_MS;
let lastTextIndex = -1;

const textBanner = { x: 182, y: 24, width: 134, height: 46 };
const textReplyButton = { x: 186, y: 55, width: 60, height: 11 };
const textIgnoreButton = { x: 252, y: 55, width: 60, height: 11 };

function nextTextDelay() {
    return TEXT_MIN_MS + Math.random() * (TEXT_MAX_MS - TEXT_MIN_MS);
}

function resetTexts() {
    notif = null;
    textCountdown = TEXT_FIRST_MS;
}

function spawnText() {

    const options = [];

    for (let i = 0; i < textMessages.length; i++) {
        const m = textMessages[i];
        if (i !== lastTextIndex && (!m.when || m.when())) options.push(i);
    }

    if (options.length === 0) {
        textCountdown = nextTextDelay();
        return;
    }

    const i = options[Math.floor(Math.random() * options.length)];
    lastTextIndex = i;
    notif = { msg: textMessages[i], left: TEXT_SHOW_MS };
}

function tickTexts(dt) {

    if (gameState !== "bedroom" || paused || player.sleeping) return;

    if (notif) {
        notif.left -= dt;

        if (notif.left <= 0) {
            notif = null;
            textCountdown = nextTextDelay();
        }

    } else {
        textCountdown -= dt;
        if (textCountdown <= 0) spawnText();
    }
}

function ignoreText() {
    notif = null;
    textCountdown = nextTextDelay();
}

function replyToText() {

    if (!notif) return;

    const reply = notif.msg.reply;

    notif = null;
    textCountdown = nextTextDelay();

    addMinutes(TEXT_REPLY_MINUTES);
    say('You: "' + reply + '" (+' + TEXT_REPLY_MINUTES + ' min)', 2200);

    checkDeadline();
}

function drawTextNotification() {

    if (!notif) return;

    const b = textBanner;

    ctx.fillStyle = "rgba(20,24,34,0.95)";
    ctx.fillRect(b.x, b.y, b.width, b.height);

    ctx.strokeStyle = "#5aa9ff";
    ctx.lineWidth = 1;
    ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.width - 1, b.height - 1);

    ctx.textAlign = "left";
    ctx.fillStyle = "#5aa9ff";
    ctx.font = "6px monospace";
    ctx.fillText("NEW MESSAGE", b.x + 4, b.y + 8);

    ctx.fillStyle = "#ffd36a";
    ctx.fillText(notif.msg.from, b.x + 4, b.y + 17);

    ctx.fillStyle = "#ffffff";

    const lines = wrapLines(notif.msg.text, b.width - 8);

    for (let i = 0; i < Math.min(2, lines.length); i++) {
        ctx.fillText(lines[i], b.x + 4, b.y + 26 + i * 8);
    }

    drawButton(textReplyButton, "REPLY (R)");
    drawButton(textIgnoreButton, "IGNORE (X)");

    ctx.fillStyle = "#5aa9ff";
    ctx.fillRect(
        b.x + 1,
        b.y + b.height - 2,
        (b.width - 2) * Math.max(0, notif.left / TEXT_SHOW_MS),
        1
    );
}

function textClick(mouse) {

    if (!notif) return false;

    if (pointInRect(mouse, textReplyButton)) {
        replyToText();
        return true;
    }

    if (pointInRect(mouse, textIgnoreButton)) {
        ignoreText();
        return true;
    }

    return pointInRect(mouse, textBanner);
}

// GAME CLOCK


let clockAcc = 0;

function tickClock(dt) {

    if (gameState !== "bedroom" || paused || player.sleeping) return;

    clockAcc += dt;

    while (clockAcc >= TIME_STEP_MS) {
        clockAcc -= TIME_STEP_MS;
        addMinutes(TIME_STEP_MINUTES);

        if (checkDeadline()) {
            clockAcc = 0;
            break;
        }
    }
}

function drawClockBar() {

    const fraction = Math.min(1, clockAcc / TIME_STEP_MS);

    ctx.fillStyle = "rgba(15,15,15,0.88)";
    ctx.fillRect(5, 58, 112, 4);

    ctx.fillStyle = "#ffd36a";
    ctx.fillRect(6, 59, 110 * fraction, 2);
}


// SPEECH / THOUGHT BUBBLE


function say(text, ms = 2500, thought = false) {
    bubble.text = text;
    bubble.thought = thought;
    bubble.end = performance.now() + ms;
}

function wrapLines(text, maxWidth) {

    const words = text.split(" ");
    const lines = [];
    let line = "";

    for (const word of words) {
        const test = line ? line + " " + word : word;

        if (ctx.measureText(test).width > maxWidth && line) {
            lines.push(line);
            line = word;
        } else {
            line = test;
        }
    }

    if (line) lines.push(line);

    return lines;
}

function drawCenteredWrappedText(text, x, y, maxWidth, lineHeight) {

    const lines = wrapLines(text, maxWidth);

    ctx.textAlign = "center";

    for (let i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], x, y + i * lineHeight);
    }
}

function drawBubble() {

    if (!bubble.text || performance.now() > bubble.end) return;

    ctx.font = "7px monospace";
    ctx.textAlign = "left";

    const lines = wrapLines(bubble.text, 78);
    const lh = 9;

    let textW = 0;

    for (const l of lines) {
        textW = Math.max(textW, ctx.measureText(l).width);
    }

    const textH = lines.length * lh;

    const rx = Math.ceil(textW / 2 * 1.35) + 5;
    const ry = Math.ceil(textH / 2 * 1.35) + 4;

    const ax = Math.round(player.x + player.width / 2);
    const ay = Math.round(player.y - 9);

    let cx, cy, tipX, tipY;

    if (ay - 8 - ry * 2 >= 3) {
        cx = ax;
        cy = ay - 8 - ry;
        tipX = ax;
        tipY = ay - 2;
    } else {
        const goRight = ax + 10 + rx * 2 <= GAME_W - 3;
        cx = goRight ? ax + 10 + rx : ax - 10 - rx;
        cy = ay + 2;
        tipX = goRight ? ax + 8 : ax - 8;
        tipY = ay + 3;
    }

    cx = Math.round(Math.max(rx + 3, Math.min(cx, GAME_W - rx - 3)));
    cy = Math.round(Math.max(ry + 3, Math.min(cy, GAME_H - ry - 3)));

    ctx.lineWidth = 1;
    ctx.strokeStyle = "#222222";
    ctx.fillStyle = "#ffffff";

    let dx = tipX - cx;
    let dy = tipY - cy;

    const len = Math.hypot(dx, dy) || 1;

    dx /= len;
    dy /= len;

    const t = 1 / Math.sqrt(
        (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry)
    );

    const edgeX = cx + dx * t;
    const edgeY = cy + dy * t;

    if (bubble.thought) {

        const gap = Math.max(4, len - t);
        const spots = [[0.25, 2.5], [0.65, 1.5]];

        for (const [p, r] of spots) {
            ctx.beginPath();
            ctx.arc(edgeX + dx * gap * p, edgeY + dy * gap * p, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }

    } else {

        const px = -dy;
        const py = dx;

        ctx.beginPath();
        ctx.moveTo(edgeX + px * 3, edgeY + py * 3);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(edgeX - px * 3, edgeY - py * 3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    }

    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#222222";

    const top = cy - textH / 2;

    for (let i = 0; i < lines.length; i++) {
        const w = ctx.measureText(lines[i]).width;
        ctx.fillText(lines[i], Math.round(cx - w / 2), Math.round(top + i * lh + 6.5));
    }
}

// DRAWING - GENERIC


function drawButton(rectangle, text) {

    ctx.fillStyle = "#454545";
    ctx.fillRect(rectangle.x, rectangle.y, rectangle.width, rectangle.height);

    ctx.strokeStyle = "#bbbbbb";
    ctx.lineWidth = 1;
    ctx.strokeRect(rectangle.x, rectangle.y, rectangle.width, rectangle.height);

    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.font = "8px monospace";

    ctx.fillText(
        text,
        rectangle.x + rectangle.width / 2,
        rectangle.y + rectangle.height / 2 + 3
    );
}

function drawRoomBackground() {

    ctx.fillStyle = "#d9c6a5";
    ctx.fillRect(0, 0, GAME_W, 48);

    ctx.fillStyle = "#8d7456";
    ctx.fillRect(0, 46, GAME_W, 4);

    ctx.fillStyle = "#b58e68";
    ctx.fillRect(0, 50, GAME_W, GAME_H - 50);

    ctx.strokeStyle = "rgba(80, 55, 35, 0.22)";
    ctx.lineWidth = 1;

    for (let y = 70; y < GAME_H; y += 22) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(GAME_W, y);
        ctx.stroke();
    }

    for (let x = 35; x < GAME_W; x += 70) {
        ctx.beginPath();
        ctx.moveTo(x, 50);
        ctx.lineTo(x, GAME_H);
        ctx.stroke();
    }

    ctx.fillStyle = "#765d48";
    ctx.fillRect(207, 7, 52, 31);

    ctx.fillStyle = "#9ed5e8";
    ctx.fillRect(211, 11, 44, 23);

    ctx.strokeStyle = "#765d48";
    ctx.beginPath();
    ctx.moveTo(233, 11);
    ctx.lineTo(233, 34);
    ctx.moveTo(211, 22);
    ctx.lineTo(255, 22);
    ctx.stroke();

    ctx.fillStyle = "#765d48";
    ctx.fillRect(275, 8, 30, 28);

    ctx.fillStyle = "#8ebc83";
    ctx.fillRect(279, 12, 22, 20);

    ctx.fillStyle = "#e8d9b9";
    ctx.fillRect(281, 25, 18, 7);
}

function drawFurniture() {

    for (const item of furniture) {

        if (item.image.loaded) {

            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = "high";

            ctx.drawImage(
                item.image,
                Math.round(item.x),
                Math.round(item.y),
                item.width,
                item.height
            );

            ctx.imageSmoothingEnabled = false;
        }

        else {

            ctx.fillStyle = item.color;
            ctx.fillRect(item.x, item.y, item.width, item.height);

            ctx.strokeStyle = "#30251d";
            ctx.lineWidth = 2;
            ctx.strokeRect(item.x, item.y, item.width, item.height);

            if (item.name === "bed") {

                ctx.fillStyle = "#e8dfd0";
                ctx.fillRect(item.x + 5, item.y + 5, item.width - 10, item.height - 10);

                ctx.fillStyle = "#9bb9d8";
                ctx.fillRect(item.x + 8, item.y + 23, item.width - 16, item.height - 31);

                ctx.fillStyle = "#ffffff";
                ctx.fillRect(item.x + 9, item.y + 8, 25, 13);

                ctx.fillStyle = "#6d8fb8";
                ctx.fillRect(item.x + 8, item.y + 37, item.width - 16, 8);
            }

            else if (item.name === "desk") {

                ctx.fillStyle = "#4b3022";
                ctx.fillRect(item.x + 4, item.y + 31, item.width - 8, 8);

                ctx.fillStyle = "#242a35";
                ctx.fillRect(item.x + 20, item.y + 4, 32, 24);

                ctx.fillStyle = "#83c8df";
                ctx.fillRect(item.x + 23, item.y + 7, 26, 17);

                ctx.fillStyle = "#d8d8d8";
                ctx.fillRect(item.x + 27, item.y + 33, 22, 3);
            }

            else if (item.name === "tv") {

                ctx.fillStyle = "#242424";
                ctx.fillRect(item.x + 3, item.y + 3, item.width - 6, item.height - 9);

                ctx.fillStyle = "#82c8d8";
                ctx.fillRect(item.x + 7, item.y + 7, item.width - 14, item.height - 17);

                ctx.fillStyle = "#242424";
                ctx.fillRect(item.x + 12, item.y + item.height - 6, item.width - 24, 4);
            }

            ctx.lineWidth = 1;
        }
    }
}


// DRAWING - CHARACTERS


const USE_PLAYER_SPRITE = false;
const playerSheet = loadGameImage("Img/player.png");

const PLAYER_FRAME_W = 18;
const PLAYER_FRAME_H = 26;
const PLAYER_WALK_FRAMES = 5;
const PLAYER_FRAME_MS = 110;

let facingLeft = false;
let lastPX = null;
let lastPY = null;
let lastMoveTime = 0;

function drawPlayerSprite(who) {

    const now = performance.now();

    const moved = lastPX !== null &&
        (who.x !== lastPX || who.y !== lastPY);

    if (moved) {
        if (who.x < lastPX) facingLeft = true;
        else if (who.x > lastPX) facingLeft = false;

        lastMoveTime = now;
    }

    lastPX = who.x;
    lastPY = who.y;

    const walking = now - lastMoveTime < 120;

    const frame = walking
        ? 1 + (Math.floor(now / PLAYER_FRAME_MS) % PLAYER_WALK_FRAMES)
        : 0;

    const dx = Math.round(who.x + who.width / 2 - PLAYER_FRAME_W / 2);
    const dy = Math.round(who.y + who.height - PLAYER_FRAME_H);

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    if (facingLeft) {
        ctx.translate(dx + PLAYER_FRAME_W, dy);
        ctx.scale(-1, 1);

        ctx.drawImage(
            playerSheet,
            frame * PLAYER_FRAME_W,
            0,
            PLAYER_FRAME_W,
            PLAYER_FRAME_H,
            0,
            0,
            PLAYER_FRAME_W,
            PLAYER_FRAME_H
        );

    } else {

        ctx.drawImage(
            playerSheet,
            frame * PLAYER_FRAME_W,
            0,
            PLAYER_FRAME_W,
            PLAYER_FRAME_H,
            dx,
            dy,
            PLAYER_FRAME_W,
            PLAYER_FRAME_H
        );
    }

    ctx.restore();
}

function drawCharacter(who) {

    if (USE_PLAYER_SPRITE && playerSheet.loaded) {
        drawPlayerSprite(who);
        return;
    }

    const x = Math.round(who.x);
    const y = Math.round(who.y);

    ctx.fillStyle = player.color;
    ctx.fillRect(x, y, who.width, who.height);

    const headX = x + 1;
    const headY = y - 9;

    ctx.fillStyle = "#e5a67a";
    ctx.fillRect(headX, headY, 10, 10);

    ctx.fillStyle = "#c14f26";
    ctx.fillRect(headX, headY - 1, 10, 4);
    ctx.fillRect(headX - 1, headY, 2, 6);

    ctx.fillStyle = "#2b2b2b";
    ctx.fillRect(headX + 2, headY + 6, 2, 1);
    ctx.fillRect(headX + 6, headY + 6, 2, 1);
}

function drawSleeper() {

    const bed = furniture.find(function (f) {
        return f.name === "bed";
    });

    const t = performance.now() / 1000;

    const headX = Math.round(bed.x + bed.width / 2) - 5;
    const headY = bed.y + 5;

    ctx.fillStyle = "#e5a67a";
    ctx.fillRect(headX, headY, 10, 10);

    ctx.fillStyle = "#c14f26";
    ctx.fillRect(headX, headY - 1, 10, 4);
    ctx.fillRect(headX - 1, headY, 2, 6);

    ctx.fillStyle = "#2b2b2b";
    ctx.fillRect(headX + 2, headY + 6, 2, 1);
    ctx.fillRect(headX + 6, headY + 6, 2, 1);

    ctx.fillStyle = "#3f78ad";
    ctx.fillRect(headX - 1, headY + 10, 12, 3);

    ctx.fillStyle = "#ffffff";

    for (let i = 0; i < 3; i++) {

        const p = (t * 0.6 + i / 3) % 1;

        ctx.font = (6 + i * 2) + "px monospace";
        ctx.globalAlpha = 1 - p;

        ctx.fillText("z", headX + 14 + i * 5, headY - 2 - p * 14);
    }

    ctx.globalAlpha = 1;
}

function drawPlayer() {
    if (player.sleeping) drawSleeper();
    else drawCharacter(player);
}


// DRAWING - BEDROOM

function drawBedroom() {

    drawRoomBackground();
    drawRoomMess();
    drawFurniture();
    drawPlayer();
    drawHUD();

    if (!player.sleeping) drawClockBar();

    drawInteractionPrompt();

    if (!player.sleeping) drawTextNotification();
}

function drawHUD() {

    ctx.fillStyle = "rgba(15,15,15,0.88)";
    ctx.fillRect(5, 5, 112, 52);

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    ctx.strokeRect(5, 5, 112, 52);

    ctx.textAlign = "left";
    ctx.font = "7px monospace";
    ctx.fillStyle = "#ffffff";

    ctx.fillText("TIME: " + formatTime(currentTime), 9, 14);
    ctx.fillText("DUE: 12:00 PM", 9, 24);

    ctx.fillText(
        "CLEANED: " + Math.min(rubbishCleaned, RUBBISH_TARGET) + " / " + RUBBISH_TARGET,
        9,
        34
    );

    ctx.fillText("CLICK RUBBISH TO COLLECT", 9, 44);

    if (roomIsClean()) {
        ctx.fillStyle = "#82e68c";
        ctx.fillText("TASK: ROOM CLEAN", 9, 53);
    } else {
        ctx.fillStyle = "#ffd36a";
        ctx.fillText("TASK: COLLECT 50", 9, 53);
    }
}

function drawInteractionPrompt() {

    if (player.sleeping) {

        ctx.fillStyle = "rgba(0,0,0,0.88)";
        ctx.fillRect(48, 163, 224, 18);

        ctx.strokeStyle = "#ffffff";
        ctx.strokeRect(48, 163, 224, 18);

        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "center";
        ctx.font = "7px monospace";

        ctx.fillText("E / SPACE - Wake up", 160, 175);
        return;
    }

    const object = getNearbyObject();

    if (!object) return;

    ctx.fillStyle = "rgba(0,0,0,0.88)";
    ctx.fillRect(48, 163, 224, 18);

    ctx.strokeStyle = "#ffffff";
    ctx.strokeRect(48, 163, 224, 18);

    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.font = "7px monospace";

    ctx.fillText(object.prompt, 160, 175);
}

// DRAWING - TRIVIA


function drawQuiz() {

    ctx.fillStyle = "#1e2027";
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    const question = quizQuestions[currentQuestion];

    if (!question) return;

    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.font = "12px monospace";
    ctx.fillText("ONLINE TRIVIA", 160, 22);

    ctx.font = "7px monospace";
    ctx.fillStyle = "#cccccc";

    ctx.fillText("Question " + (currentQuestion + 1) + " / 5", 160, 33);
    ctx.fillText("Correct: " + correctAnswers + "   (this is NOT homework)", 160, 43);

    ctx.fillStyle = "#ffffff";
    ctx.font = "9px monospace";

    drawCenteredWrappedText(question.question, 160, 61, 270, 11);

    quizButtons = [];

    for (let i = 0; i < 4; i++) {

        const button = {
            x: 35,
            y: 87 + i * 23,
            width: 250,
            height: 18
        };

        quizButtons.push(button);

        ctx.fillStyle = "#393d49";
        ctx.fillRect(button.x, button.y, button.width, button.height);

        ctx.strokeStyle = "#777d8e";
        ctx.lineWidth = 1;
        ctx.strokeRect(button.x, button.y, button.width, button.height);

        ctx.fillStyle = "#ffffff";
        ctx.font = "8px monospace";
        ctx.textAlign = "left";

        ctx.fillText(
            (i + 1) + ". " + question.answers[i],
            button.x + 8,
            button.y + 12
        );
    }
}

function drawQuizTimer() {

    const left = Math.max(0, QUESTION_TIME - quizElapsed);
    const fraction = left / QUESTION_TIME;
    const seconds = Math.ceil(left / 1000);

    const x = 30;
    const y = 4;
    const w = 230;
    const h = 5;

    ctx.fillStyle = "#393d49";
    ctx.fillRect(x, y, w, h);

    ctx.fillStyle = fraction > 0.5
        ? "#72e58c"
        : fraction > 0.25
            ? "#f1d66b"
            : "#ef7777";

    ctx.fillRect(x, y, w * fraction, h);

    ctx.strokeStyle = "#777d8e";
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

    ctx.fillStyle = fraction > 0.25 ? "#ffffff" : "#ef7777";
    ctx.textAlign = "left";
    ctx.font = "7px monospace";

    ctx.fillText(seconds + "s", x + w + 5, y + 6);
}

function drawQuizResult() {

    ctx.fillStyle = "#1d1f26";
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff";
    ctx.font = "13px monospace";

    ctx.fillText("TRIVIA RESULT", 160, 27);

    ctx.font = "9px monospace";
    ctx.fillText("Score: " + correctAnswers + " / 5", 160, 52);

    ctx.fillStyle = "#f1d66b";
    ctx.font = "16px monospace";

    ctx.fillText(
        correctAnswers === 5
            ? "USELESS GENIUS"
            : correctAnswers >= 3
                ? "NOT BAD"
                : "OOF",
        160,
        76
    );

    ctx.fillStyle = "#f2c96d";
    ctx.font = "8px monospace";
    ctx.fillText("That wasted 30 minutes.", 160, 95);

    ctx.fillStyle = "#ffffff";
    ctx.fillText("Time: " + formatTime(currentTime), 160, 108);

    quizAgainButton = { x: 40, y: 125, width: 110, height: 30 };
    drawButton(quizAgainButton, "PLAY AGAIN");

    quizBackButton = { x: 170, y: 125, width: 110, height: 30 };
    drawButton(quizBackButton, "BACK");
}

// DRAWING - TV CLEANING MINI GAME


function drawTVGame() {

    drawRoomBackground();

    ctx.fillStyle = "rgba(15,15,15,0.88)";
    ctx.fillRect(0, 0, GAME_W, 44);

    const timeRemaining = Math.max(
        0,
        Math.ceil((TV_ROUND_MS - tvElapsed) / 1000)
    );

    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.font = "12px monospace";

    ctx.fillText("TV GAME: CLEAN UP!", 160, 15);

    ctx.font = "8px monospace";

    ctx.fillText("Round: " + tvScore, 60, 29);

    ctx.fillText(
        "Room: " + Math.min(rubbishCleaned, RUBBISH_TARGET) + " / " + RUBBISH_TARGET,
        160,
        29
    );

    ctx.fillText("Time: " + timeRemaining, 260, 29);

    ctx.fillStyle = "#cccccc";
    ctx.font = "7px monospace";

    ctx.fillText(
        "Walk into the rubbish to clean it up!  (WASD / arrows)",
        160,
        40
    );

    for (const piece of rubbish) {
        drawRubbishPiece(piece.x, piece.y, piece.type);
    }

    drawCharacter(cleaner);

    ctx.textAlign = "left";
    ctx.font = "8px monospace";

    for (const f of floaters) {
        ctx.globalAlpha = Math.max(0, f.life / 600);
        ctx.fillStyle = "#ffffff";
        ctx.fillText("+1", f.x, f.y - (600 - f.life) / 40);
    }

    ctx.globalAlpha = 1;
}

function drawTVResult() {

    ctx.fillStyle = "#1d1f26";
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff";
    ctx.font = "14px monospace";

    ctx.fillText("CLEANING ROUND OVER", 160, 28);

    ctx.font = "9px monospace";

    ctx.fillText(
        "Collected: " + tvScore + "   Best: " + tvBest,
        160,
        52
    );

    ctx.fillText(
        "Room: " + Math.min(rubbishCleaned, RUBBISH_TARGET) + " / " + RUBBISH_TARGET + " cleaned",
        160,
        68
    );

    if (roomIsClean()) {
        ctx.fillStyle = "#72e58c";
        ctx.fillText("The room is spotless! Wait for 12:00.", 160, 87);
    } else {
        ctx.fillStyle = "#f2c96d";
        ctx.fillText("30 minutes have passed.", 160, 87);
    }

    ctx.fillStyle = "#ffffff";
    ctx.fillText("Time: " + formatTime(currentTime), 160, 103);

    if (roomIsClean()) {

        tvPlayAgainButton = null;
        tvBackButton = { x: 105, y: 125, width: 110, height: 30 };

        drawButton(tvBackButton, "BACK");

    } else {

        tvPlayAgainButton = { x: 40, y: 125, width: 110, height: 30 };
        drawButton(tvPlayAgainButton, "CLEAN MORE");

        tvBackButton = { x: 170, y: 125, width: 110, height: 30 };
        drawButton(tvBackButton, "BACK");
    }
}

// DRAWING - END SCREENS


const nextDayButton = { x: 90, y: 135, width: 140, height: 30 };
const deadlineAgainButton = { x: 100, y: 135, width: 120, height: 30 };

function drawDeadlineMissed() {

    ctx.fillStyle = "#351919";
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    ctx.textAlign = "center";
    ctx.fillStyle = "#ff7e7e";
    ctx.font = "16px monospace";

    ctx.fillText("ROOM STILL A MESS", 160, 50);

    ctx.fillStyle = "#ffffff";
    ctx.font = "9px monospace";

    ctx.fillText("The inspection was at 12:00 PM", 160, 78);

    ctx.fillText(
        "Rubbish cleaned: " + Math.min(rubbishCleaned, RUBBISH_TARGET) + " / " + RUBBISH_TARGET,
        160,
        100
    );

    ctx.fillText("Current Time: " + formatTime(currentTime), 160, 118);

    drawButton(deadlineAgainButton, "PLAY AGAIN");
}

function drawDayComplete() {

    ctx.fillStyle = "#17261d";
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    ctx.textAlign = "center";
    ctx.fillStyle = "#72e58c";
    ctx.font = "15px monospace";

    ctx.fillText("TUESDAY COMPLETE", 160, 45);

    ctx.fillStyle = "#ffffff";
    ctx.font = "9px monospace";

    ctx.fillText("It's 12:00 PM and the room is spotless.", 160, 75);
    ctx.fillText("Rubbish cleaned: " + rubbishCleaned, 160, 95);
    ctx.fillText("On to Wednesday...", 160, 115);

    drawButton(nextDayButton, "GO TO WEDNESDAY");
}

function goToNextDay() {
    saveGame();
    window.location.href = NEXT_PAGE;
}


// PAUSE


const resumeButton = { x: 105, y: 76, width: 110, height: 25 };
const menuButton = { x: 105, y: 108, width: 110, height: 25 };

function getPauseButton() {
    return { x: GAME_W - 26, y: 5, width: 20, height: 14 };
}

function pauseGame() {
    if (gameState === "start" || gameState === "deadlineMissed" || gameState === "dayComplete") return;
    paused = true;
    for (const k in keys) keys[k] = false;
}

function resumeGame() {
    paused = false;
}

function drawPauseButton() {

    const b = getPauseButton();

    ctx.fillStyle = "rgba(15,15,15,0.88)";
    ctx.fillRect(b.x, b.y, b.width, b.height);

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.width - 1, b.height - 1);

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(b.x + 6, b.y + 3, 3, 8);
    ctx.fillRect(b.x + 11, b.y + 3, 3, 8);
}

function drawPauseOverlay() {

    ctx.fillStyle = "rgba(0,0,0,0.7)";
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.font = "16px monospace";

    ctx.fillText("PAUSED", 160, 55);

    drawButton(resumeButton, "RESUME");
    drawButton(menuButton, "MAIN MENU");

    ctx.fillStyle = "#cccccc";
    ctx.font = "7px monospace";
    ctx.textAlign = "center";

    ctx.fillText("P / ESC to resume", 160, 151);

    ctx.fillStyle = lastSavedAt ? "#72e58c" : "#ef7777";

    ctx.fillText(
        lastSavedAt
            ? "Progress saved automatically"
            : "Progress NOT saved (storage blocked)",
        160,
        164
    );
}

// START SCREEN


const startButton = { x: 105, y: 82, width: 110, height: 26 };
const newGameButton = { x: 105, y: 112, width: 110, height: 22 };
const tutorialButton = { x: 105, y: 138, width: 110, height: 22 };

function openTutorial() {
    window.location.href = TUTORIAL_PAGE;
}

function drawStartBackground() {

    ctx.fillStyle = "#1b2030";
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    const cx = GAME_W / 2;
    const cy = GAME_H / 2;
    const r = 84;

    const now = new Date();

    const sec = now.getSeconds() + now.getMilliseconds() / 1000;
    const min = now.getMinutes() + sec / 60;
    const hr = (now.getHours() % 12) + min / 60;

    function hand(angle, length, width, color) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(
            cx + Math.sin(angle) * length,
            cy - Math.cos(angle) * length
        );
        ctx.stroke();
    }

    ctx.save();
    ctx.globalAlpha = 0.4;
    ctx.lineCap = "round";

    ctx.fillStyle = "#262c42";
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#cfd3e0";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.lineWidth = 2;

    for (let i = 0; i < 12; i++) {

        const a = (i * Math.PI) / 6;
        const len = i % 3 === 0 ? 9 : 4;

        ctx.beginPath();

        ctx.moveTo(
            cx + Math.sin(a) * (r - 5),
            cy - Math.cos(a) * (r - 5)
        );

        ctx.lineTo(
            cx + Math.sin(a) * (r - 5 - len),
            cy - Math.cos(a) * (r - 5 - len)
        );

        ctx.stroke();
    }

    hand((hr / 12) * Math.PI * 2, r * 0.5, 4, "#cfd3e0");
    hand((min / 60) * Math.PI * 2, r * 0.75, 3, "#cfd3e0");
    hand((sec / 60) * Math.PI * 2, r * 0.82, 1.5, "#ffd36a");

    ctx.fillStyle = "#ffd36a";
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
}

function drawStartScreen() {

    drawStartBackground();

    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd36a";
    ctx.font = "18px monospace";

    ctx.fillText("I'LL DO IT LATER", 160, 45);

    ctx.fillStyle = "#cfd3e0";
    ctx.font = "8px monospace";

    ctx.fillText("Tuesday: clean your room before 12:00 PM", 160, 62);

    const saved = hasSavedGame();

    drawButton(startButton, saved ? "CONTINUE" : "PLAY");

    if (saved) drawButton(newGameButton, "NEW GAME");

    drawButton(tutorialButton, "HOW TO PLAY");

    if (!storageWorks()) {

        ctx.fillStyle = "#ef7777";
        ctx.font = "6px monospace";

        ctx.fillText(
            "Saving is blocked by this browser (private mode / file://?)",
            160,
            180
        );
    }

    if (Math.floor(performance.now() / 600) % 2 === 0) {

        ctx.fillStyle = "#ffffff";
        ctx.font = "7px monospace";

        ctx.fillText(
            "ENTER: play/continue  -  N: new game  -  T: tutorial",
            160,
            168
        );
    }

    ctx.fillStyle = "#8d93a8";
    ctx.font = "6px monospace";

    ctx.fillText(
        "WASD / Arrows: move   E: interact   P: pause",
        160,
        GAME_H - 10
    );
}

// SAVE / LOAD


const SAVE_KEY = "illDoItLater_tuesday_save_v1";
const DAY_KEY = "illDoItLater_day";

let returningToMondayForNewGame = false;

function startWholeGameAgain() {

    returningToMondayForNewGame = true;

    try {
        localStorage.removeItem("illDoItLater_save_v1");
        localStorage.removeItem("illDoItLater_tuesday_save_v1");
        localStorage.setItem(DAY_KEY, "monday");
    } catch (error) {}

    window.location.href = "monday.html";
}

let lastSavedAt = 0;

function storageWorks() {

    try {
        localStorage.setItem("__test", "1");
        localStorage.removeItem("__test");
        return true;
    } catch (error) {
        return false;
    }
}

function hasSavedGame() {

    try {
        return !!localStorage.getItem(SAVE_KEY);
    } catch (error) {
        return false;
    }
}

function saveGame() {

    if (returningToMondayForNewGame) return;

    if (gameState === "dayComplete") {

        try {
            localStorage.setItem(DAY_KEY, "wednesday");
            localStorage.removeItem(SAVE_KEY);
        } catch (error) {}

        return;
    }

    if (gameState === "deadlineMissed") {

        try {
            localStorage.removeItem(SAVE_KEY);
        } catch (error) {}

        return;
    }

    const save = {
        version: 1,
        gameState,
        currentTime,
        rubbishCleaned,
        roomMess,
        tvRounds,
        tvBest,
        triviaRuns,
        player: {
            x: player.x,
            y: player.y,
            sleeping: !!player.sleeping
        },
        quizQuestions,
        currentQuestion,
        correctAnswers,
        wrongAnswers,
        quizElapsed,
        tv: {
            score: tvScore,
            elapsed: tvElapsed,
            spawnTimer: tvSpawnTimer,
            rubbish: rubbish,
            cleaner: {
                x: cleaner.x,
                y: cleaner.y
            }
        },
        bubble: {
            text: bubble.text,
            thought: bubble.thought
        }
    };

    try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(save));
        lastSavedAt = performance.now();
    }
    catch (error) {
        console.warn("Could not save game progress:", error);
    }
}

function loadGame() {

    let save;

    try {
        const raw = localStorage.getItem(SAVE_KEY);

        if (!raw) return false;

        save = JSON.parse(raw);

    } catch (error) {
        console.warn("Could not load saved game:", error);
        return false;
    }

    if (!save || save.version !== 1 || !save.player) return false;

    gameState = save.gameState || "bedroom";

    if ([
        "start",
        "quiz",
        "quizResult",
        "tv",
        "tvResult",
        "deadlineMissed",
        "dayComplete"
    ].includes(gameState)) {
        gameState = "bedroom";
    }

    currentTime = Number.isFinite(save.currentTime)
        ? save.currentTime
        : START_TIME;

    rubbishCleaned = save.rubbishCleaned || 0;

    if (Array.isArray(save.roomMess) && save.roomMess.length === RUBBISH_TARGET) {

        for (let i = 0; i < roomMess.length; i++) {
            Object.assign(roomMess[i], save.roomMess[i]);
        }

    } else {

        for (let i = 0; i < Math.min(rubbishCleaned, roomMess.length); i++) {
            roomMess[i].collected = true;
        }
    }

    tvRounds = save.tvRounds || 0;
    tvBest = save.tvBest || 0;
    triviaRuns = save.triviaRuns || 0;

    player.x = Number.isFinite(save.player.x) ? save.player.x : 145;
    player.y = Number.isFinite(save.player.y) ? save.player.y : 145;
    player.sleeping = false;

    quizQuestions = Array.isArray(save.quizQuestions) ? save.quizQuestions : [];
    currentQuestion = save.currentQuestion || 0;
    correctAnswers = save.correctAnswers || 0;
    wrongAnswers = save.wrongAnswers || 0;
    quizElapsed = save.quizElapsed || 0;

    quizButtons = [];
    quizAgainButton = null;
    quizBackButton = null;

    const tv = save.tv || {};

    tvScore = tv.score || 0;
    tvElapsed = tv.elapsed || 0;

    tvSpawnTimer = Number.isFinite(tv.spawnTimer)
        ? tv.spawnTimer
        : TV_SPAWN_MS;

    rubbish = Array.isArray(tv.rubbish) ? tv.rubbish : [];
    floaters = [];

    if (tv.cleaner) {
        cleaner.x = tv.cleaner.x;
        cleaner.y = tv.cleaner.y;
    }

    tvPlayAgainButton = null;
    tvBackButton = null;

    if (gameState === "quiz" && !quizQuestions[currentQuestion]) {
        gameState = "bedroom";
    }

    if (gameState === "tv" && rubbish.length === 0) {
        gameState = "bedroom";
    }

    bubble.text = "";
    bubble.thought = false;
    bubble.end = 0;

    paused = false;

    for (const key in keys) keys[key] = false;

    return true;
}


// START / RESTART


function restartGame() {

    gameState = "bedroom";
    currentTime = START_TIME;

    rubbishCleaned = 0;

    for (const piece of roomMess) {
        piece.collected = false;
        piece.clicks = 0;
    }

    tvRounds = 0;
    tvBest = 0;
    triviaRuns = 0;

    quizQuestions = [];
    currentQuestion = 0;
    correctAnswers = 0;
    wrongAnswers = 0;
    quizElapsed = 0;

    quizButtons = [];
    quizAgainButton = null;
    quizBackButton = null;

    tvScore = 0;
    tvElapsed = 0;
    tvSpawnTimer = TV_SPAWN_MS;

    rubbish = [];
    floaters = [];

    tvPlayAgainButton = null;
    tvBackButton = null;

    player.x = 145;
    player.y = 145;
    player.sleeping = false;

    statusMessage = "";
    statusMessageEnd = 0;

    for (const key in keys) keys[key] = false;

    resetTexts();
    clockAcc = 0;
}

function startGame(forceNew = false) {

    resetTexts();

    if (forceNew) {

        try {
            localStorage.removeItem(SAVE_KEY);
            localStorage.setItem(DAY_KEY, "tuesday");
        } catch (error) {}
    }

    if (!forceNew && loadGame()) {
        paused = false;
        return;
    }

    restartGame();
    paused = false;

    player.sleeping = false;
    player.x = 145;
    player.y = 145;

    bubble.text = "";
    bubble.text = "";
    bubble.end = 0;

    gameState = "bedroom";

    saveGame();
}


// MOUSE


canvas.addEventListener("click", function (event) {

    const mouse = getMousePosition(event);

    if (gameState === "start") {

        if (pointInRect(mouse, startButton)) {
            startGame();
        }

        else if (hasSavedGame() && pointInRect(mouse, newGameButton)) {
            startWholeGameAgain();
        }

        else if (pointInRect(mouse, tutorialButton)) {
            openTutorial();
        }

        return;
    }

    if (gameState === "deadlineMissed") {
        if (pointInRect(mouse, deadlineAgainButton)) startGame(true);
        return;
    }

    if (gameState === "dayComplete") {
        if (pointInRect(mouse, nextDayButton)) goToNextDay();
        return;
    }

    if (paused) {

        if (pointInRect(mouse, resumeButton)) {
            resumeGame();
        }

        else if (pointInRect(mouse, menuButton)) {
            saveGame();
            paused = false;
            gameState = "start";
        }

        return;
    }

    if (pointInRect(mouse, getPauseButton())) {
        pauseGame();
        return;
    }

    if (gameState === "bedroom") {

        if (!player.sleeping) {

            if (clickRubbish(mouse)) {
                saveGame();
                return;
            }

            textClick(mouse);
        }
    }

    else if (gameState === "quiz") {

        for (let i = 0; i < quizButtons.length; i++) {

            if (pointInRect(mouse, quizButtons[i])) {
                answerQuiz(i);
                return;
            }
        }
    }

    else if (gameState === "quizResult") {

        if (quizAgainButton && pointInRect(mouse, quizAgainButton)) {
            startQuiz();
        }

        else if (quizBackButton && pointInRect(mouse, quizBackButton)) {
            gameState = "bedroom";
        }
    }

    else if (gameState === "tvResult") {

        if (tvPlayAgainButton && pointInRect(mouse, tvPlayAgainButton)) {
            startTVGame();
        }

        else if (tvBackButton && pointInRect(mouse, tvBackButton)) {
            gameState = "bedroom";
        }
    }
});


// DRAW GAME / GAME LOOP


function drawGame(dt) {

    if (paused) bubble.end += dt;

    ctx.clearRect(0, 0, GAME_W, GAME_H);

    if (gameState === "start") drawStartScreen();
    else if (gameState === "bedroom") drawBedroom();
    else if (gameState === "deadlineMissed") drawDeadlineMissed();
    else if (gameState === "dayComplete") drawDayComplete();

    if (
        gameState === "bedroom" &&
        bubble.text &&
        performance.now() < bubble.end
    ) {
        drawBubble();
    }

    if (gameState === "bedroom") {
        drawPauseButton();
    }

    if (paused) drawPauseOverlay();
}

function updateQuiz(dt) {

    if (gameState !== "quiz" || paused) return;

    quizElapsed += dt;

    if (quizElapsed >= QUESTION_TIME) {
        submitAnswer(-1);
    }
}

let lastFrameTime = performance.now();

function gameLoop() {

    const now = performance.now();

    const dt = Math.min(now - lastFrameTime, 250);

    lastFrameTime = now;

    movePlayer();
    tickClock(dt);
    tickTexts(dt);

    drawGame(dt);

    requestAnimationFrame(gameLoop);
}


// AUTOSAVE


setInterval(saveGame, 1000);

window.addEventListener("pagehide", saveGame);
window.addEventListener("beforeunload", saveGame);

document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") saveGame();
});


// START


if (!loadGame()) restartGame();

gameState = "bedroom";
player.sleeping = false;
paused = false;
bubble.text = "";
bubble.end = 0;

gameLoop();

console.log("tuesday.js loaded - bedroom cleaning gameplay active");
