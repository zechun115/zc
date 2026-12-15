// ==================== 全站页面骨架：本页导览 ====================
// 目的：让所有页面共享同一套"顶栏 → KPI → 结论 → 本页导览 → 分区卡片"节奏。
// 做法：按页面里已有的 .card > h3 自动生成吸顶目录，不向 HTML 里复制粘贴导航代码；
//       给每个目标元素补齐 id 与 scroll-margin-top，并在滚动时高亮当前分区。
// 首页（index.html）不是 .card 结构，额外识别 .map-stage / .data-section-header / .data-row / .data-source-card；
// 剧情页自带 #storyNav（在 HTML 里手写），这里直接跳过。
(function () {
  'use strict';

  var CONCLUSION_HINTS = ['核心结论', '执行摘要', '全局数据画像'];
  var NAV_OFFSET = 150;

  function cleanLabel(el) {
    var clone = el.cloneNode(true);
    clone.querySelectorAll('img, .method-tag, .kpi-unit, .kpi-count').forEach(function (n) { n.remove(); });
    return (clone.textContent || '').replace(/\s+/g, ' ').replace(/^[\s·•]+/, '').trim();
  }

  function isConclusion(el) {
    var h = el.querySelector(':scope > h3');
    var text = h ? (h.textContent || '') : '';
    return CONCLUSION_HINTS.some(function (k) { return text.indexOf(k) !== -1; });
  }

  function collectSections(container) {
    // 主路径：标准内容页 —— 每个 .card 直接子级 h3 就是一个分区
    var cards = [].slice.call(container.querySelectorAll('.card'))
      .filter(function (c) { return c.querySelector(':scope > h3'); });

    if (cards.length >= 3) {
      var conclusion = cards.filter(isConclusion)[0] || null;
      var list = cards.filter(function (c) { return c !== conclusion; })
        .map(function (c) { return { el: c, label: cleanLabel(c.querySelector(':scope > h3')) }; })
        .filter(function (it) { return it.label; });
      if (list.length >= 2) {
        return { items: list, anchor: conclusion };
      }
    }

    // 回退路径：首页 / 自定义骨架页
    var root = document.getElementById('dataSection') || container;
    var marks = [].slice.call(root.querySelectorAll('.map-stage, .data-section-header, .card, .data-row, .data-source-card'));
    var mapStage = document.getElementById('mapStage');
    if (mapStage && marks.indexOf(mapStage) === -1) marks.unshift(mapStage);
    // 去掉被其他标记包含的子元素（例如卡片里的内嵌 .card）
    marks = marks.filter(function (el) {
      return !marks.some(function (other) { return other !== el && other.contains(el); });
    });
    var items = marks.map(function (el) {
      var label = '';
      if (el.classList.contains('map-stage')) label = '提瓦特地图';
      else if (el.classList.contains('data-row')) label = '官方角色视频双榜';
      else if (el.classList.contains('data-source-card')) label = '数据来源与口径';
      else {
        var h = el.querySelector(':scope > h3, :scope > .data-section-header > h3, :scope > h4');
        if (h) label = cleanLabel(h);
      }
      return label ? { el: el, label: label } : null;
    }).filter(Boolean);
    if (items.length < 2) return null;

    var rootCards = [].slice.call(root.querySelectorAll('.card'))
      .filter(function (c) { return c.querySelector(':scope > h3'); });
    var conclusionCard = rootCards.filter(isConclusion)[0] || null;
    return { items: items, anchor: conclusionCard || items[0].el };
  }

  function build() {
    if (document.getElementById('storyNav') || document.getElementById('pageToc')) return;
    var container = document.querySelector('.container');
    if (!container) return;

    var found = collectSections(container);
    if (!found || found.items.length < 2) return;
    var items = found.items;
    var anchor = found.anchor;

    items.forEach(function (it, i) {
      if (!it.el.id) it.el.id = 'sec_' + (i + 1);
      it.id = it.el.id;
    });

    var holder = document.createElement('nav');
    holder.className = 'section-nav';
    holder.id = 'pageToc';
    holder.setAttribute('aria-label', '本页导览');
    holder.innerHTML = '<span class="sec-nav-lead">本页导览</span>' +
      items.map(function (it, i) {
        return '<a class="sec-nav-link" href="#' + it.id + '" title="' + it.label.replace(/"/g, '&quot;') + '">' +
          '<span class="sec-nav-count">' + (i + 1 < 10 ? '0' : '') + (i + 1) + '</span>' + it.label + '</a>';
      }).join('');

    // 插在「核心结论」之后（结论先读，再按目录跳转）；没有结论卡则放在第一个分区前
    if (anchor && anchor.parentNode) {
      anchor.parentNode.insertBefore(holder, anchor.nextSibling);
    } else {
      items[0].el.parentNode.insertBefore(holder, items[0].el);
    }

    // 锚点留出顶部固定导航栏 + 吸顶导览的高度
    items.forEach(function (it) {
      it.el.style.scrollMarginTop = (NAV_OFFSET - 18) + 'px';
    });

    var links = [].slice.call(holder.querySelectorAll('.sec-nav-link'));

    holder.addEventListener('click', function (e) {
      var a = e.target.closest('a.sec-nav-link');
      if (!a) return;
      var target = document.getElementById(a.getAttribute('href').slice(1));
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (history.replaceState) history.replaceState(null, '', '#' + target.id);
    });

    var ticking = false;
    function sync() {
      ticking = false;
      var line = window.scrollY + NAV_OFFSET;
      var current = null;
      for (var i = 0; i < items.length; i++) {
        var el = document.getElementById(items[i].id);
        if (!el) continue;
        var top = el.getBoundingClientRect().top + window.scrollY;
        if (top <= line) current = items[i].id;
      }
      // 尚未滚过第一个分区（如首页地图区）时，高亮第一项
      if (!current) current = items[0].id;
      links.forEach(function (a) {
        a.classList.toggle('active', a.getAttribute('href') === '#' + current);
      });
    }

    window.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(sync);
    }, { passive: true });
    window.addEventListener('resize', sync, { passive: true });
    window.addEventListener('load', sync);
    sync();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', build);
  } else {
    build();
  }
})();


// ==================== 导览条增强：溢出提示 + 当前项自动滚入视野 ====================
// 适用于全站所有 .section-nav（含剧情页自建的 #storyNav）。
// 不改变结构，只补：① 可横向滚动时右缘渐隐；② 滚动页面时把 active 胶囊滚进可视区。
(function () {
  'use strict';

  function enhance(nav) {
    if (!nav || nav.dataset.navPolished === '1') return;
    nav.dataset.navPolished = '1';

    function syncOverflow() {
      var max = nav.scrollWidth - nav.clientWidth;
      var canScroll = max > 2;
      nav.classList.toggle('nav-overflow', canScroll);
      nav.classList.toggle('nav-at-end', !canScroll || nav.scrollLeft >= max - 2);
    }

    nav.addEventListener('scroll', syncOverflow, { passive: true });
    window.addEventListener('resize', syncOverflow, { passive: true });

    var raf = null;
    function keepActive() {
      raf = null;
      var a = nav.querySelector('.sec-nav-link.active');
      if (!a) return;
      var nr = nav.getBoundingClientRect();
      var ar = a.getBoundingClientRect();
      if (ar.left < nr.left + 64 || ar.right > nr.right - 12) {
        var target = nav.scrollLeft + (ar.left - nr.left) - Math.max(64, (nr.width - ar.width) / 2);
        if (nav.scrollTo) nav.scrollTo({ left: Math.max(0, target), behavior: 'smooth' });
        else nav.scrollLeft = Math.max(0, target);
      }
    }
    window.addEventListener('scroll', function () {
      if (raf) return;
      raf = window.requestAnimationFrame(keepActive);
    }, { passive: true });

    syncOverflow();
    setTimeout(syncOverflow, 200);
    setTimeout(syncOverflow, 800);
  }

  function init() {
    [].forEach.call(document.querySelectorAll('.section-nav'), enhance);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  window.addEventListener('load', init);
})();
