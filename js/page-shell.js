// ==================== 全站页面骨架：本页导览 ====================
// 目的：让 7 个页面共享同一套"顶栏 → KPI → 结论 → 本页导览 → 分区卡片"节奏。
// 做法：按页面里已有的 .card > h3 自动生成吸顶目录，不向 HTML 里复制粘贴导航代码。
// 剧情页已有手写 #storyNav（带自己的滚动高亮），这里直接跳过。
(function () {
  'use strict';

  var CONCLUSION_HINTS = ['核心结论', '执行摘要', '全局数据画像'];

  function labelOf(h3) {
    var clone = h3.cloneNode(true);
    // 去掉图标与方法标签，只保留标题主干
    clone.querySelectorAll('img, .method-tag, .kpi-unit').forEach(function (n) { n.remove(); });
    return (clone.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function build() {
    if (document.getElementById('storyNav')) return; // 剧情页自带
    var container = document.querySelector('.container');
    if (!container) return;

    var cards = [].slice.call(container.querySelectorAll('.card'))
      .filter(function (c) { return c.querySelector(':scope > h3'); });

    if (cards.length < 3) return;

    var conclusionIdx = -1;
    var sections = cards.filter(function (c, i) {
      var h = c.querySelector(':scope > h3');
      var text = h.textContent || '';
      var isConclusion = CONCLUSION_HINTS.some(function (k) { return text.indexOf(k) !== -1; });
      if (isConclusion && conclusionIdx === -1) {
        conclusionIdx = i;
        return false;
      }
      return true;
    });

    if (sections.length < 2) return;

    var holder = document.createElement('nav');
    holder.className = 'section-nav';
    holder.id = 'pageToc';
    holder.setAttribute('aria-label', '本页导览');

    var items = sections.map(function (c, i) {
      if (!c.id) c.id = 'sec_' + (i + 1);
      return { id: c.id, label: labelOf(c.querySelector(':scope > h3')) };
    }).filter(function (it) { return it.label; });

    holder.innerHTML = '<span class="sec-nav-lead">本页导览</span>' +
      items.map(function (it, i) {
        return '<a class="sec-nav-link" href="#' + it.id + '">' +
          '<span class="sec-nav-count">' + (i + 1 < 10 ? '0' : '') + (i + 1) + '</span>' + it.label + '</a>';
      }).join('');

    // 插在"核心结论"之后（结论先读，再按目录跳转）；没有结论卡则放在第一个分区前
    var anchor = conclusionIdx >= 0 ? cards[conclusionIdx] : sections[0];
    if (anchor && anchor.parentNode) {
      anchor.parentNode.insertBefore(holder, anchor.nextSibling);
    } else {
      sections[0].parentNode.insertBefore(holder, sections[0]);
    }

    // 卡片锚点留出固定导航栏 + 吸顶目录的高度
    items.forEach(function (it) {
      var el = document.getElementById(it.id);
      if (el) el.style.scrollMarginTop = '132px';
    });

    var links = [].slice.call(holder.querySelectorAll('.sec-nav-link'));
    var ticking = false;

    function sync() {
      ticking = false;
      var line = window.scrollY + 150;
      var current = items[0] ? items[0].id : null;
      for (var i = 0; i < items.length; i++) {
        var el = document.getElementById(items[i].id);
        if (!el) continue;
        var top = el.getBoundingClientRect().top + window.scrollY;
        if (top <= line) current = items[i].id;
      }
      links.forEach(function (a) {
        a.classList.toggle('active', a.getAttribute('href') === '#' + current);
      });
    }

    window.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(sync);
    }, { passive: true });
    sync();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', build);
  } else {
    build();
  }
})();
