/* ==================== 视觉氛围层脚本 ====================
   仅负责向每个页面顶栏横幅（.page-hero）注入纯装饰的「星辉罗盘」徽记，
   样式全部在 css/visual.css 中定义。不参与任何数据计算与布局。
   © 米哈游版权所有 · 仅供个人学习
   ==================================================================== */

(function () {
  "use strict";

  function injectEmblem() {
    document.querySelectorAll(".page-hero").forEach(function (hero) {
      if (hero.querySelector(".hero-emblem")) return;
      var emblem = document.createElement("div");
      emblem.className = "hero-emblem";
      emblem.setAttribute("aria-hidden", "true");
      emblem.innerHTML = "<i></i><b></b><s></s>";
      // 放在遮罩层之后、内容层之前：位于背景之上、标题文字之下
      var content = hero.querySelector(".page-hero-content");
      if (content && content.parentNode === hero) {
        hero.insertBefore(emblem, content);
      } else {
        hero.appendChild(emblem);
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", injectEmblem);
  } else {
    injectEmblem();
  }
})();
