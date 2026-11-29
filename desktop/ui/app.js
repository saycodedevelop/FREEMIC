const $ = (id) => document.getElementById(id);
const invoke = window.__TAURI__.core.invoke;
let busy = false;
let running = false;
function message(text, error = false) {
  $("message").textContent = text;
  $("message").classList.toggle("error", error);
}
function buttons() {
  $("start").disabled = busy || running;
  $("stop").disabled = busy || !running;
}
async function refresh() {
  try {
    const s = await invoke("host_status");
    running = s.running;
    $("status").textContent = running ? "พร้อมรับเสียง" : "ยังไม่เริ่ม";
    $("status").classList.toggle("live", running);
    $("addresses").textContent = s.addresses.join(" / ") || "แสดงเมื่อเปิด Host";
    $("output").textContent = s.output || "อุปกรณ์เริ่มต้นของ Windows";
    $("count").textContent = `${s.microphones.length} / 2`;
    $("microphones").replaceChildren();
    if (!s.microphones.length) {
      const empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = "รอเชื่อมต่อไมค์จากมือถือ";
      $("microphones").append(empty);
    }
    s.microphones.forEach((ip, index) => {
      const mic = document.createElement("div");
      mic.className = "mic";
      mic.textContent = `● ไมค์ ${index + 1} · ${ip}`;
      $("microphones").append(mic);
    });
    $("packets").textContent = `${s.packets.toLocaleString()} แพ็กเก็ต · ทิ้ง ${s.dropped.toLocaleString()}`;
    $("warning").textContent = s.warning || "";
    if (s.error) message(s.error, true);
    buttons();
  } catch (e) { message(String(e), true); }
}
async function action(command) {
  busy = true; buttons(); message("กำลังดำเนินการ…");
  try {
    await invoke(command);
    message(command === "start_host" ? "เปิดแอปบนมือถือแล้วเลือก KaraokeLink PC" : "หยุด Host แล้ว");
  } catch (e) { message(String(e), true); }
  finally { busy = false; await refresh(); buttons(); }
}
$("start").addEventListener("click", () => action("start_host"));
$("stop").addEventListener("click", () => action("stop_host"));
$("gain").addEventListener("input", async (event) => {
  const value = Number(event.target.value);
  $("gain-value").textContent = `${value}%`;
  try { await invoke("set_gain", { gain: value / 100 }); } catch (e) { message(String(e), true); }
});
$("music-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  try { await invoke("open_music", { url: $("music-url").value.trim() }); }
  catch (e) { message(String(e), true); }
});
async function poll() { await refresh(); setTimeout(poll, 700); }
poll();
