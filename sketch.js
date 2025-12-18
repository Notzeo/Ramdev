let video;
let poseNet;
let poses = [];
let currentPose = "";
let isActive = false;
let speechCooldown = 0;

// Pose Configuration (Target Angles)
const poseTargets = {
    tadasana: {
        name: "Tadasana",
        joints: [
            { id: ['leftShoulder', 'leftElbow', 'leftWrist'], target: 180, weight: 1, msg: "Straighten your left arm" },
            { id: ['rightShoulder', 'rightElbow', 'rightWrist'], target: 180, weight: 1, msg: "Straighten your right arm" },
            { id: ['leftShoulder', 'leftHip', 'leftKnee'], target: 180, weight: 1, msg: "Stand tall, don't lean" }
        ],
        intro: "Stand straight with your feet together and arms by your side."
    },
    warrior2: {
        name: "Warrior II",
        joints: [
            { id: ['leftShoulder', 'rightShoulder', 'rightElbow'], target: 180, weight: 1, msg: "Keep your arms horizontal" },
            { id: ['rightHip', 'rightKnee', 'rightAnkle'], target: 90, weight: 1, msg: "Bend your front knee more" },
            { id: ['leftHip', 'leftKnee', 'leftAnkle'], target: 180, weight: 1, msg: "Keep your back leg straight" }
        ],
        intro: "Step your feet wide, turn your right foot out, and extend your arms."
    },
    tree: {
        name: "Tree Pose",
        joints: [
            { id: ['leftHip', 'leftKnee', 'leftAnkle'], target: 45, weight: 1, msg: "Bring your foot to your inner thigh" },
            { id: ['leftShoulder', 'leftElbow', 'leftWrist'], target: 180, weight: 1, msg: "Reach your arms to the sky" }
        ],
        intro: "Balance on one leg and bring your other foot to your thigh."
    }
};

// --- NAVIGATION LOGIC ---
function navigateTo(pageId) {
    document.getElementById('landing-page').style.display = 'none';
    document.getElementById('selection-page').style.display = 'none';
    document.getElementById('detection-page').style.display = 'none';
    document.getElementById(pageId + '-page').style.display = 'block';
}

function startDetection() {
    currentPose = document.getElementById('pose-dropdown').value;
    document.getElementById('current-pose-name').innerText = poseTargets[currentPose].name;
    navigateTo('detection');
    isActive = true;
    
    // Voice Intro
    speak(poseTargets[currentPose].intro);
    
    // Initialize Camera and PoseNet
    if (!video) {
        setupP5();
    } else {
        loop();
    }
}

function stopDetection() {
    isActive = false;
    noLoop();
    if (video) video.stop();
    navigateTo('selection');
}

// --- P5.JS CORE ---
function setupP5() {
    const canvas = createCanvas(640, 480);
    canvas.parent('canvas-wrapper');
    video = createCapture(VIDEO);
    video.size(width, height);
    video.hide();

    poseNet = ml5.poseNet(video, () => console.log("PoseNet Loaded"));
    poseNet.on('pose', (results) => {
        poses = results;
    });
}

function draw() {
    if (!isActive) return;

    // --- MIRRORING LOGIC ---
    push(); // Save current state
    translate(width, 0); // Move the origin to the top-right corner
    scale(-1, 1); // Flip the x-axis
    
    // Everything drawn between push() and pop() will be mirrored
    image(video, 0, 0, width, height);
    
    if (poses.length > 0) {
        let pose = poses[0].pose;
        drawKeypoints(pose);
    }
    pop(); // Restore state (so text/UI isn't flipped)

    // Evaluate pose logic (Angles remain the same even if mirrored)
    if (poses.length > 0) {
        evaluatePose(poses[0].pose);
    }
}

function drawKeypoints(pose) {
    for (let kp of pose.keypoints) {
        if (kp.score > 0.5) {
            fill(45, 106, 79);
            noStroke();
            // Since we are inside the mirrored push/pop, 
            // the dots will automatically align with your body
            ellipse(kp.position.x, kp.position.y, 12, 12);
        }
    }
}

// --- ANGLE CALCULATION ---
function getAngle(p1, p2, p3) {
    let angle = Math.abs(Math.atan2(p3.y - p2.y, p3.x - p2.x) - Math.atan2(p1.y - p2.y, p1.x - p2.x));
    let degree = angle * (180 / Math.PI);
    if (degree > 180) degree = 360 - degree;
    return degree;
}

function evaluatePose(pose) {
    let targetConfig = poseTargets[currentPose];
    let totalError = 0;
    let validJoints = 0;
    let feedback = "Great posture!";

    targetConfig.joints.forEach(j => {
        const [a, b, c] = j.id;
        if (pose[a] && pose[b] && pose[c]) {
            let currentAngle = getAngle(pose[a], pose[b], pose[c]);
            let error = Math.abs(currentAngle - j.target);
            
            if (error > 15) {
                feedback = j.msg;
            }
            
            totalError += error;
            validJoints++;
        }
    });

    if (validJoints > 0) {
        let avgError = totalError / validJoints;
        let accuracy = Math.max(0, Math.min(100, 100 - avgError));
        
        document.getElementById('accuracy-val').innerText = Math.round(accuracy);
        document.getElementById('correction-text').innerText = feedback;

        // Voice Feedback Logic
        if (accuracy < 80) {
            speak(feedback, true);
        } else if (accuracy > 90) {
            speak("Perfect! Hold it there.", true);
        }
    }
}

// --- VOICE API ---
function speak(text, useCooldown = false) {
    if (useCooldown && millis() < speechCooldown) return;
    
    window.speechSynthesis.cancel(); // Stop current speech
    let msg = new SpeechSynthesisUtterance(text);
    msg.rate = 0.8;
    
    // Attempt Indian accent if available
    let voices = window.speechSynthesis.getVoices();
    let indVoice = voices.find(v => v.lang.includes('en-IN'));
    if (indVoice) msg.voice = indVoice;

    window.speechSynthesis.speak(msg);
    
    if (useCooldown) {
        speechCooldown = millis() + 4000; // 4 second silence between tips
    }
}