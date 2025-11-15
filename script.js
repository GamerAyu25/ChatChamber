//  Firebase Config
const firebaseConfig = {
  apiKey: "AIzaSyDUf5I1qDvd102NimBIwov64xS0dTtwr5Y",
  authDomain: "chat-app-18086.firebaseapp.com",
  projectId: "chat-app-18086",
  storageBucket: "chat-app-18086.appspot.com",
  messagingSenderId: "531805665560",
  appId: "1:531805665560:web:02a0850547e430b2a0c66d",
  measurementId: "G-EM1Z230QPL"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.database();
const storage = firebase.storage();

// ---------------------------
// 🔐 AUTHENTICATION
// ---------------------------
function googleLogin() {
    const provider = new firebase.auth.GoogleAuthProvider();
    auth.signInWithPopup(provider).then(() => {
        window.location.href = "room.html";
    });
}

function logout() {
    auth.signOut().then(() => {
        window.location.href = "index.html";
    });
}


// ---------------------------
// 📧 MODAL UI HELPERS
// ---------------------------
function showEmailLogin() {
    const box = document.getElementById('emailLoginBox');
    if (box) box.classList.remove('hidden');
}

function hideEmailLogin() {
    const box = document.getElementById('emailLoginBox');
    if (box) box.classList.add('hidden');
}

function showUserList() {
    const modal = document.getElementById('userListModal');
    if (modal) modal.classList.remove('hidden');
}

function hideUserList() {
    const modal = document.getElementById('userListModal');
    if (modal) modal.classList.add('hidden');
}

function showProfileModal() {
    const user = auth.currentUser;
    if (!user) return;

    const nicknameInput = document.getElementById('nicknameInput');
    const bioInput = document.getElementById('bioInput');
    const pfpPreview = document.getElementById('pfpPreview');

    db.ref(`users/${user.uid}/profile`).get().then(snapshot => {
        const profile = snapshot.val();
        nicknameInput.value = profile?.displayName || user.displayName;
        bioInput.value = profile?.bio || '';
        pfpPreview.src = profile?.photoURL || user.photoURL || 'https://i.pravatar.cc/120';
    });

    document.getElementById('profileModal').classList.remove('hidden');
}

function hideProfileModal() {
    document.getElementById('profileModal').classList.add('hidden');
}


// ---------------------------
// 👤 PROFILE MANAGEMENT
// ---------------------------
function loadUserProfile(uid) {
    const userPhoto = document.getElementById("userPhoto");
    const userName = document.getElementById("userName");
    const userNameLobby = document.getElementById("userNameLobby");

    db.ref(`users/${uid}/profile`).get().then(snapshot => {
        const profile = snapshot.val();
        const displayName = profile?.displayName || auth.currentUser.displayName;
        const photoURL = profile?.photoURL || auth.currentUser.photoURL || 'https://i.pravatar.cc/45';
        
        if (userName) userName.innerText = displayName;
        if (userPhoto) userPhoto.src = photoURL;
        if (userNameLobby) userNameLobby.innerText = displayName;

    }).catch(() => {
        const displayName = auth.currentUser.displayName;
        const photoURL = auth.currentUser.photoURL || 'https://i.pravatar.cc/45';
        if (userName) userName.innerText = displayName;
        if (userPhoto) userPhoto.src = photoURL;
        if (userNameLobby) userNameLobby.innerText = displayName;
    });
}

function previewImage(event) {
    if (!event.target.files[0]) return;
    const reader = new FileReader();
    reader.onload = function(){
        const output = document.getElementById('pfpPreview');
        output.src = reader.result;
    };
    reader.readAsDataURL(event.target.files[0]);
}

async function saveProfile() {
    const user = auth.currentUser;
    if (!user) return;

    const saveBtn = document.getElementById('saveProfileBtn');
    saveBtn.disabled = true;
    saveBtn.innerText = 'Saving...';

    const pfpFile = document.getElementById('pfpInput').files[0];
    const nickname = document.getElementById('nicknameInput').value.trim();
    const bio = document.getElementById('bioInput').value.trim();

    if (!nickname) {
        alert("Nickname cannot be empty.");
        saveBtn.disabled = false;
        saveBtn.innerText = 'Save Changes';
        return;
    }
    
    let photoURL = null;

    if (pfpFile) {
        const storageRef = storage.ref(`profile_pictures/${user.uid}`);
        try {
            const uploadTask = await storageRef.put(pfpFile);
            photoURL = await uploadTask.ref.getDownloadURL();
        } catch (error) {
            console.error("Error uploading image: ", error);
            alert("Failed to upload image.");
            saveBtn.disabled = false;
            saveBtn.innerText = 'Save Changes';
            return;
        }
    }

    const authUpdates = { displayName: nickname };
    const dbUpdates = { displayName: nickname, bio: bio };

    if (photoURL) {
        authUpdates.photoURL = photoURL;
        dbUpdates.photoURL = photoURL;
    }

    try {
        await user.updateProfile(authUpdates);
        await db.ref(`users/${user.uid}/profile`).update(dbUpdates);
        
        saveBtn.innerText = 'Saved!';
        loadUserProfile(user.uid); 
        setTimeout(() => {
            hideProfileModal();
            saveBtn.disabled = false;
            saveBtn.innerText = 'Save Changes';
        }, 1000);

    } catch (error) {
        console.error("Error updating profile: ", error);
        alert("Failed to save profile.");
        saveBtn.disabled = false;
        saveBtn.innerText = 'Save Changes';
    }
}


// ---------------------------
// 🚪 LOBBY/ROOM PAGE LOGIC (`room.html`)
// ---------------------------
if (window.location.pathname.includes("room.html")) {
    auth.onAuthStateChanged(user => {
        if (!user) {
            window.location.href = "index.html";
            return;
        }
        loadUserProfile(user.uid);
    });
}


// ---------------------------
// 💬 CHAT PAGE LOGIC (`chat.html`)
// ---------------------------
if (window.location.pathname.includes("chat.html")) {
    auth.onAuthStateChanged(user => {
        if (!user) {
            window.location.href = "index.html";
            return;
        }
        const roomId = localStorage.getItem("roomId");
        if (!roomId) {
            alert("No room selected. Redirecting to lobby.");
            window.location.href = "room.html";
            return;
        }
        document.getElementById("roomIdLabel").innerText = "Room: " + roomId;
        setupPresence(user, roomId);
        listenMessages(user, roomId);
        listenToMembers(roomId);

        // ===== INITIALIZE EMOJI PICKER =====
        const emojiBtn = document.getElementById('emoji-btn');
        const messageInput = document.getElementById('messageInput');
        
        const picker = new EmojiButton({
            theme: 'dark',
            position: 'top-start'
        });

        picker.on('emoji', selection => {
            messageInput.value += selection.emoji;
            messageInput.focus();
        });

        emojiBtn.addEventListener('click', () => {
            picker.togglePicker(emojiBtn);
        });
        // =====================================
    });
}


// ---------------------------
// 🙋‍♂️ USER PRESENCE & MEMBER LIST (Chat Page)
// ---------------------------
function setupPresence(user, roomId) {
    const presenceRef = db.ref(`rooms/${roomId}/members/${user.uid}`);
    presenceRef.set({
        name: user.displayName,
        photoURL: user.photoURL
    });
    presenceRef.onDisconnect().remove();
}

function listenToMembers(roomId) {
    const membersRef = db.ref(`rooms/${roomId}/members`);
    membersRef.on('value', (snapshot) => {
        const members = snapshot.val();
        const userListContainer = document.getElementById('userListContainer');
        const userCountLabel = document.getElementById('userCountLabel');
        
        if (!userListContainer || !userCountLabel) {
            return;
        }
        
        userListContainer.innerHTML = '';
        if (members) {
            const count = Object.keys(members).length;
            userCountLabel.innerText = `${count} Online`;
            Object.values(members).forEach(member => {
                const photo = member.photoURL || 'https://i.pravatar.cc/40';
                const userItemHTML = `
                    <div class="user-list-item">
                        <img src="${photo}" class="user-list-pic" alt="avatar">
                        <span>${member.name}</span>
                    </div>
                `;
                userListContainer.innerHTML += userItemHTML;
            });
        } else {
            userCountLabel.innerText = '0 Online';
            userListContainer.innerHTML = '<p style="opacity: 0.7;">It\'s quiet in here...</p>';
        }
    });
}


// ---------------------------
// 📡 MESSAGE HANDLING (Chat Page)
// ---------------------------
function sendMessage() {
    const messageInput = document.getElementById("messageInput");
    const msg = messageInput.value.trim();
    if (!msg) return;
    const roomId = localStorage.getItem("roomId");
    const user = auth.currentUser;
    db.ref("rooms/" + roomId + "/messages").push({
        text: msg,
        sender: user.uid,
        name: user.displayName,
        time: Date.now()
    });
    messageInput.value = "";
    messageInput.focus();
}

function listenMessages(user, roomId) {
    const messagesRef = db.ref("rooms/" + roomId + "/messages");
    messagesRef.limitToLast(100).on("child_added", snap => {
        const chatBox = document.getElementById("chatMessages");
        
        if (!chatBox) {
            return;
        }

        const msg = snap.val();
        const div = document.createElement("div");
        div.classList.add("message");
        div.classList.add(msg.sender === user.uid ? "mine" : "theirs");
        
        const nameEl = document.createElement('b');
        nameEl.textContent = msg.name;
        
        const textEl = document.createTextNode(msg.text);
        
        div.appendChild(nameEl);
        div.appendChild(document.createElement('br'));
        div.appendChild(textEl);
        
        chatBox.appendChild(div);
        scrollToBottom();
    });
}


// ---------------------------
// 🏠 ROOM CREATION & JOINING
// ---------------------------
function joinRoom() {
    const roomId = document.getElementById("roomIdInput").value.trim();
    if (!roomId) return alert("Please enter a room ID.");
    db.ref("rooms/" + roomId).get().then(snap => {
        if (!snap.exists()) return alert("Room not found!");
        localStorage.setItem("roomId", roomId);
        localStorage.setItem("isHost", "false");
        window.location.href = "chat.html";
    });
}

function createRoomFromForm() {
    const roomId = document.getElementById("roomIdInput").value.trim();
    if (!roomId) return alert("Please enter or generate a Room ID.");
    const user = auth.currentUser;
    if (!user) return alert("You must be logged in to create a room.");
    const maxUsers = document.getElementById("maxUsersInput").value.trim();
    const sessionTime = document.getElementById("sessionTimeInput").value.trim();
    db.ref("rooms/" + roomId).set({
        host: user.uid,
        createdAt: Date.now(),
        maxUsers: maxUsers ? Number(maxUsers) : null,
        sessionTime: sessionTime ? Number(sessionTime) : null
    }).then(() => {
        localStorage.setItem("roomId", roomId);
        localStorage.setItem("isHost", "true");
        window.location.href = "chat.html";
    });
}

function leaveRoom(event) {
    if (event) event.stopPropagation();
    const isHost = localStorage.getItem("isHost") === "true";
    const roomId = localStorage.getItem("roomId");
    const user = auth.currentUser;
    if (user && roomId) {
        db.ref(`rooms/${roomId}/members/${user.uid}`).remove();
    }
    if (isHost && roomId) {
        db.ref("rooms/" + roomId).remove();
    }
    window.location.href = "room.html";
}


// ---------------------------
// 🛠️ UTILITY & HELPER FUNCTIONS
// ---------------------------
function goToCreateRoom() {
    window.location.href = "create-room.html";
}

function autoGenRoom() {
    const randomID = Math.random().toString(36).substring(2, 9);
    document.getElementById("roomIdInput").value = randomID;
}

function generateRoomId() {
    return Math.random().toString(36).substring(2, 8);
}

function scrollToBottom() {
    const chatBox = document.getElementById("chatMessages");
    if (chatBox) {
        chatBox.scrollTop = chatBox.scrollHeight;
    }
}