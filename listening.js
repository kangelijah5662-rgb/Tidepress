// An album carries notation and its own offline instruments. The first play
// renders PCM locally. No account, pre-rendered media or upload is required.
window.Listening = async function (raw, edit) {
  const { song, layout, render } = Arrange.listening(raw);
  const view = Film.sequence(song, layout),
    dialog = document.createElement("dialog");
  dialog.className = "listening";
  dialog.innerHTML =
    '<div class="row"><h2></h2><div class="row"><button id="listenEdit">进入编曲</button><button id="listenClose">关闭</button></div></div><div class="row listenTransport"><button id="listenStart" class="dark">播放整曲</button><span role="status" id="listenStatus">首次播放将在本机合成</span><audio controls hidden></audio></div><div id="screen"></div><div id="chapters"></div><p>点曲名跳到这一段。进入编曲可以修改乐谱或导出音频。按 Esc 回到工坊。</p>';
  document.body.append(dialog);
  const $ = (q) => dialog.querySelector(q),
    a = $("audio"),
    play = $("#listenStart"),
    status = $("#listenStatus");
  $("h2").textContent = song.title || "潮刻组曲";
  $("#screen").append(view.c);
  let url = "",
    busy = false,
    at = 0,
    raf = 0,
    last = -1;
  function paint() {
    const time = url ? a.currentTime : at;
    view.draw(time);
    const i = layout.rows.findLastIndex((r) => r.start <= time * 44100);
    if (i !== last) {
      last = i;
      Array.from($("#chapters").children).forEach((b, j) =>
        b.setAttribute("aria-pressed", j === i),
      );
    }
  }
  function tick() {
    paint();
    if (!a.paused) raf = requestAnimationFrame(tick);
  }
  a.onplay = () => {
    cancelAnimationFrame(raf);
    tick();
  };
  a.onseeked = paint;
  a.onended = paint;
  async function start() {
    if (busy) return;
    try {
      if (!url) {
        busy = true;
        play.disabled = true;
        play.textContent = "合成中";
        const blob = await render(
          () => {
            if (!dialog.open) throw Error("已关闭");
          },
          (i, n) =>
            (status.textContent = "正在合成第 " + i + " / " + n + " 段"),
        );
        if (!dialog.open) return;
        url = URL.createObjectURL(blob);
        a.src = url;
        a.hidden = false;
        play.hidden = true;
        status.textContent = "";
        a.currentTime = at;
      }
      await a.play();
    } catch (e) {
      status.textContent = url ? "请点播放器继续" : e.message;
      play.textContent = "重试";
    } finally {
      busy = false;
      play.disabled = false;
    }
  }
  play.onclick = start;
  song.rows.forEach(({ score }, i) => {
    const b = document.createElement("button");
    b.textContent = String(i + 1).padStart(2, "0") + "　" + score.title;
    b.onclick = () => {
      at = layout.rows[i].start / 44100;
      if (url) a.currentTime = at;
      paint();
      start();
    };
    $("#chapters").append(b);
  });
  $("#listenClose").onclick = () => dialog.close();
  $("#listenEdit").onclick = () => {
    dialog.close();
    edit(song);
  };
  dialog.onclose = () => {
    cancelAnimationFrame(raf);
    a.pause();
    if (url) URL.revokeObjectURL(url);
    dialog.remove();
  };
  dialog.showModal();
  play.focus({ preventScroll: true });
  paint();
};
