(() => {
  const DB_KEY = "cartshare_rooms_v1";
  const channel = ("BroadcastChannel" in window) ? new BroadcastChannel("cartshare_sync") : null;
  let currentRoom = null;
  let currentUser = null;
  let rooms = loadRooms();

  const $ = id => document.getElementById(id);
  function loadRooms() {
    try { return JSON.parse(localStorage.getItem(DB_KEY) || "{}"); }
    catch { return {}; }
  }
  function saveRooms() {
    localStorage.setItem(DB_KEY, JSON.stringify(rooms));
    if (channel) channel.postMessage({ type: "refresh", room: currentRoom });
  }
  function makeCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "";
    do { code = Array.from({length:6}, () => chars[Math.floor(Math.random()*chars.length)]).join(""); }
    while (rooms[code]);
    return code;
  }
  function notify(text) {
    const toast = $("toast"); toast.textContent = text; toast.classList.add("show");
    setTimeout(() => toast.classList.remove("show"), 2200);
  }
  function welcomeError(text) { $("welcomeMessage").textContent = text; }
  function cleanName() { return $("userName").value.trim().replace(/\s+/g," "); }
  function enterRoom(code, name) {
    currentRoom = code; currentUser = name;
    const room = rooms[code];
    if (!room.members.includes(name)) room.members.push(name);
    addActivity(`${name} joined the room`);
    saveRooms();
    $("welcomeView").classList.add("d-none");
    $("roomView").classList.remove("d-none");
    $("roomTitle").textContent = "Shopping room";
    $("roomCodeLabel").textContent = code;
    $("currentUserLabel").textContent = name;
    render();
  }
  function addActivity(message) {
    const room = rooms[currentRoom];
    room.activities.unshift({ message, by: currentUser, at: new Date().toISOString() });
    room.activities = room.activities.slice(0,40);
  }
  $("createRoomBtn").addEventListener("click", () => {
    const name = cleanName();
    if (!name) return welcomeError("Please enter your name.");
    const code = makeCode();
    rooms[code] = { members: [], items: [], activities: [] };
    enterRoom(code, name);
  });
  $("joinRoomBtn").addEventListener("click", () => {
    const name = cleanName(), code = $("roomCodeInput").value.trim().toUpperCase();
    if (!name) return welcomeError("Please enter your name.");
    if (!/^[A-Z0-9]{6}$/.test(code)) return welcomeError("Enter a valid 6-character room code.");
    rooms = loadRooms();
    if (!rooms[code]) return welcomeError("Room not found in this browser. Create it first or use the same browser profile.");
    enterRoom(code, name);
  });
  $("addItemForm").addEventListener("submit", event => {
    event.preventDefault();
    const name = $("itemName").value.trim();
    const qty = Number($("itemQty").value), price = Number($("itemPrice").value);
    if (!name || !Number.isInteger(qty) || qty < 1 || !Number.isFinite(price) || price < 0) return notify("Enter valid item details.");
    const item = { id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), name, qty, price, addedBy: currentUser, at: new Date().toISOString() };
    rooms[currentRoom].items.push(item);
    addActivity(`${currentUser} added ${qty} × ${name}`);
    saveRooms(); render(); event.target.reset(); $("itemQty").value = 1; $("itemName").focus();
  });
  $("cartList").addEventListener("click", event => {
    const button = event.target.closest("[data-remove]");
    if (!button) return;
    const item = rooms[currentRoom].items.find(x => x.id === button.dataset.remove);
    if (!item) return;
    rooms[currentRoom].items = rooms[currentRoom].items.filter(x => x.id !== item.id);
    addActivity(`${currentUser} removed ${item.name}`);
    saveRooms(); render();
  });
  $("clearCartBtn").addEventListener("click", () => {
    if (!rooms[currentRoom].items.length) return notify("Cart is already empty.");
    if (!confirm("Remove every item from this room's cart?")) return;
    rooms[currentRoom].items = [];
    addActivity(`${currentUser} cleared the cart`);
    saveRooms(); render();
  });
  $("copyCodeBtn").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(currentRoom); notify("Room code copied."); }
    catch { notify("Room code: " + currentRoom); }
  });
  $("leaveRoomBtn").addEventListener("click", () => {
    currentRoom = null; currentUser = null;
    $("roomView").classList.add("d-none"); $("welcomeView").classList.remove("d-none");
    $("userName").value = ""; $("roomCodeInput").value = ""; welcomeError("");
  });
  $("printReceiptBtn").addEventListener("click", () => {
    const room = rooms[currentRoom];
    const date = new Date().toLocaleString();
    const lines = room.items.map(i => `${i.name} | Qty: ${i.qty} | ₹${(i.price*i.qty).toFixed(2)} | Added by: ${i.addedBy}`);
    const receipt = `CARTSHARE GROUP RECEIPT\nRoom: ${currentRoom}\nGenerated: ${date}\n\n${lines.join("\n") || "No items"}\n\nTOTAL: ₹${total(room.items).toFixed(2)}\n\nMembers: ${room.members.join(", ")}`;
    const win = window.open("", "_blank", "width=700,height=700");
    if (!win) { notify("Allow pop-ups to print the receipt."); return; }
    const safe = receipt.replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
    win.document.write(`<html><head><title>CartShare Receipt</title><style>body{font:14px Arial;padding:35px;color:#222}pre{white-space:pre-wrap;font:14px/1.8 monospace}h1{font-size:22px}</style></head><body><h1>CartShare — Group Receipt</h1><pre>${safe}</pre><script>window.onload=()=>window.print();<\/script></body></html>`);
    win.document.close();
  });
  function total(items) { return items.reduce((sum, i) => sum + i.qty*i.price, 0); }
  function escapeHTML(value) { return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
  function render() {
    const room = rooms[currentRoom]; if (!room) return;
    $("itemCount").textContent = `${room.items.length} ${room.items.length === 1 ? "item" : "items"}`;
    $("cartTotal").textContent = "₹" + total(room.items).toFixed(2);
    $("cartList").innerHTML = room.items.length ? room.items.map(i => `
      <div class="cart-item">
        <div><div class="item-title">${escapeHTML(i.name)}</div><div class="item-meta">Qty ${i.qty} · Added by ${escapeHTML(i.addedBy)}</div></div>
        <div class="item-price">₹${(i.price*i.qty).toFixed(2)}</div>
        <button class="remove-btn" data-remove="${escapeHTML(i.id)}" aria-label="Remove ${escapeHTML(i.name)}" title="Remove">×</button>
      </div>`).join("") : `<div class="empty-state">🧺<h3>Your cart is empty</h3><p>Add the first item to get started.</p></div>`;
    $("memberList").innerHTML = room.members.map(m => `<div class="member"><div class="avatar">${escapeHTML(m.charAt(0).toUpperCase())}</div><div>${escapeHTML(m)}${m===currentUser ? '<small>You</small>' : ''}</div></div>`).join("");
    $("activityList").innerHTML = room.activities.length ? room.activities.map(a => `<div class="activity"><span class="activity-dot"></span><div>${escapeHTML(a.message)}<time>${new Date(a.at).toLocaleString()}</time></div></div>`).join("") : '<p class="muted">No activity yet.</p>';
  }
  function refreshFromStorage() {
    const previous = currentRoom;
    rooms = loadRooms();
    if (previous && rooms[previous]) render();
  }
  window.addEventListener("storage", event => { if (event.key === DB_KEY) refreshFromStorage(); });
  if (channel) channel.onmessage = event => { if (event.data?.type === "refresh") refreshFromStorage(); };
})();
