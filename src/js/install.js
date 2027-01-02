/* Where is this running? iPhones keep a separate log for Safari and for the Home Screen app, so this decides what to say first. */
const HOME = (() => {
  const ua = navigator.userAgent,
    // iPad Safari calls itself a Mac, but no Mac has a touch screen
    ios = /iPhone|iPod/.test(ua)
      ? 'iPhone'
      : /iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
        ? 'iPad'
        : '',
    app = navigator.standalone === true || matchMedia('(display-mode:standalone)').matches,
    // The browser inside another app cannot add to the Home Screen
    inside =
      ios && !app && (!/Safari\//.test(ua) || /FBA[NV]|Instagram|GSA\/|Line\/|Snapchat|TikTok|musical_ly/.test(ua)),
    other = /CriOS|FxiOS|EdgiOS|OPT\/|OPiOS|DuckDuckGo/.test(ua);
  // iOS 26 and later report an old system version, but the Safari version is still right
  return { ios, app, inside, other, safari: +(/Version\/(\d+)/.exec(ua) || [])[1] || 0, device: ios || 'device' };
})();

/* the card at the top of Today: one at a time, most important first */
let cardNow = '';
const putOff = k => +pref.get('off-' + k, 0) > Date.now();
const dayMs = 864e5;
function cards() {
  const n = rows.length,
    last = +pref.get('backup', 0),
    mended = unjson(pref.get('mended', ''));
  let h = '';
  const card = (k, title, text, act, label, no = 'Not now') =>
    `<div class="cd tell"><h2>${title}</h2><p class="sub">${text}</p><div class="duo">${act ? `<button class="yes" data-card="${act}">${label}</button>` : ''}<button class="lk" data-card="off" data-k="${k}">${no}</button></div></div>`;
  if (!ready) h = '';
  else if (mended)
    h = card(
      'mended',
      'Your log was repaired',
      mended.whole
        ? `The saved log was missing or damaged, so it was put back from the spare copy: ${ents(mended.n)}.`
        : `The saved log was damaged. ${mended.n ? `${ents(mended.n)} could be read and ${mended.n === 1 ? 'is' : 'are'}` : 'Nothing in it could be read, but it is'} still here. The latest may be missing, so check your last few days.`,
      '',
      '',
      'OK',
    );
  else if (HOME.ios && !HOME.app && !putOff('home'))
    h = n
      ? card(
          'home',
          'Bring your log to the app',
          `${ents(n)} ${n === 1 ? 'is' : 'are'} in this browser. The app on your Home Screen keeps its own log, so take a copy along.`,
          'move',
          'Show me how',
        )
      : card(
          'home',
          'Add Poop log to your Home Screen',
          'The app on your Home Screen keeps its own log. Entries made here won’t show up there.',
          'add',
          'Show me how',
        );
  // A backup is worth asking about when there is something new to lose, and not more than once a month
  else if (n >= 20 && Date.now() - last > 30 * dayMs && n - +pref.get('backup-n', 0) >= 10 && !putOff('backup'))
    h = card(
      'backup',
      'Time for a backup',
      `${last ? `Your last one was ${shortDate(last)}.` : `Your ${ents(n)} are only on this ${HOME.device}.`} Saving a copy takes a few seconds.`,
      'backup',
      'Save a backup',
    );
  if (h !== cardNow) $('cards').innerHTML = cardNow = h; // Today redraws every minute: leave focus alone when nothing changed
}
$('cards').onclick = e => {
  const b = e.target.closest('[data-card]');
  if (!b) return;
  const a = b.dataset.card,
    k = b.dataset.k;
  if (a === 'backup') backup();
  else if (a === 'off') {
    if (k === 'mended') pref.set('mended', '');
    else {
      // Each "Not now" waits longer: a month, two, three
      const c = +pref.get('no-' + k, 0) + 1;
      pref.set('no-' + k, c);
      pref.set('off-' + k, Date.now() + (k === 'home' ? 7 : 30 * Math.min(c, 3)) * dayMs);
    }
    cards();
    if (document.activeElement === document.body) refocus(null);
  } else hello(a);
};

/* first run */
const pic = {
  share:
    '<svg class="ig" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15.5V3.5M8 7l4-4 4 4M8 10H6.5A1.5 1.5 0 0 0 5 11.5v8A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 17.5 10H16"/></svg>',
  plus: '<svg class="ig" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/></svg>',
  dots: '<svg class="ig" viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor" stroke="none"><circle cx="6" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="18" cy="12" r="2"/></g></svg>',
  back: '<svg class="ig" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5L8 12l6.5 6.5"/></svg>',
};
// Small drawings of what to look for, in the order it appears on screen
const see = {
  dots: () =>
    `<div class="see bar" aria-hidden="true"><i>${pic.back}</i><b>${esc(location.hostname)}</b><i class="hit">${pic.dots}</i></div>`,
  menu: () =>
    `<div class="see bar" aria-hidden="true"><i>${pic.back}</i><b>${esc(location.hostname)}</b><i class="hit">${pic.share}</i></div>`,
  row: () =>
    `<div class="see list" aria-hidden="true"><p class="hit"><span>Add to Home Screen</span>${pic.plus}</p></div>`,
  web: () =>
    `<div class="see list" aria-hidden="true"><p><span>Open as Web App</span><u></u></p><p class="hit mid"><span>Add</span></p></div>`,
};
const word = (w, p) =>
  `<span class="key${w ? '' : ' dots'}">${w || '<span class="i-vh">the More button, three dots,</span>'}${p ? pic[p] : ''}</span>`;
function steps(move) {
  const st = (t, small, art = '') => `<li><div><p>${t}</p>${small ? `<small>${small}</small>` : ''}${art}</div></li>`;
  if (HOME.inside)
    return (
      st(
        'Open this page in Safari',
        'This browser belongs to another app and can’t add to the Home Screen. Look in its menu for Open in Safari, or copy the link.',
        '<button class="yes" data-hi="copy">Copy the link</button>',
      ) + st('Then follow the steps there', 'It takes about ten seconds.')
    );
  const first = HOME.other
      ? st(`Tap ${word('Share', 'share')}`, 'It’s next to the address, or in the menu.')
      : HOME.ios === 'iPad'
        ? st(`Tap ${word('Share', 'share')}`, 'It’s at the top right, beside the address.', see.menu())
        : HOME.safari >= 26
          ? st(`Tap ${word('', 'dots')} then ${word('Share', 'share')}`, 'No dots? Look for Share itself.', see.dots())
          : st(`Tap ${word('Share', 'share')}`, 'It’s at the bottom of Safari.'),
    add = st(`Tap ${word('Add to Home Screen')}`, 'Scroll down a little to find it.', see.row()),
    done = st(
      `Tap ${word('Add')}`,
      HOME.safari >= 26 ? 'Leave “Open as Web App” switched on.' : '',
      HOME.safari >= 26 ? see.web() : '',
    );
  if (!move) return first + add + done;
  const saved = Date.now() - +pref.get('backup', 0) < 36e5 && +pref.get('backup-n', 0) >= rows.length;
  return (
    st(
      'Save a copy of your log',
      saved ? 'Saved. You’ll open it in the app in a moment.' : 'Choose Save to Files, so the app can find it.',
      `<button class="${saved ? 'yes did' : 'yes'}" data-hi="save">${saved ? 'Save it again' : 'Save a copy'}</button>`,
    ) +
    st(
      'Add the app to your Home Screen',
      `${HOME.safari >= 26 && HOME.ios === 'iPhone' ? `Tap ${word('', 'dots')} then ` : 'Tap '}${word('Share', 'share')}, then ${word('Add to Home Screen')}, then ${word('Add')}.`,
    ) +
    st(`Open the app and tap ${word('I have a backup')}`, 'Pick the copy you saved. That’s it.')
  );
}
const scene = {
  add: () => [
    HOME.inside ? 'Almost there' : 'First, give it a home',
    HOME.inside
      ? 'Poop log works best from your Home Screen.'
      : 'Add Poop log to your Home Screen and log from there. Safari keeps a separate log.',
    `<ol class="steps">${steps()}</ol><p class="then">${HOME.inside ? '' : 'Then open it from its new icon.'}</p>`,
    '<button class="alt" data-hi="later">Not now</button>',
  ],
  move: () => [
    'Bring your log along',
    `${ents(rows.length)} ${rows.length === 1 ? 'is' : 'are'} in this browser. The app keeps its own log, and Safari can clear a site you haven’t opened for a week.`,
    `<ol class="steps">${steps(!HOME.inside)}</ol>`,
    '<button class="alt" data-hi="later">Not now</button>',
  ],
  app: () => [
    'Ready when you are',
    '',
    `<ul class="facts"><li>${icon(3)}<p><b>Done in seconds</b>Tap + and pick the one that looks right.</p></li><li><svg viewBox="0 0 80 56" aria-hidden="true"><rect x="22" y="24" width="36" height="28" rx="8" fill="var(--teal)"/><path d="M29 25v-6a11 11 0 0 1 22 0v6" fill="none" stroke="var(--teal)" stroke-width="6"/><path d="M40 35v7" stroke="var(--on)" stroke-width="5" stroke-linecap="round"/></svg><p><b>Strictly between you and it</b>No account. Your log stays on this ${HOME.device}.</p></li><li><svg viewBox="0 0 80 56" aria-hidden="true"><g fill="var(--poo)"><rect x="14" y="32" width="14" height="20" rx="5"/><rect x="33" y="20" width="14" height="32" rx="5"/></g><rect x="52" y="6" width="14" height="46" rx="5" fill="var(--teal)"/></svg><p><b>It gets better as you go</b>Patterns, streaks and a Wrapped of your own.</p></li></ul>`,
    '<button class="cta" data-hi="start">Start logging</button><button class="alt" data-hi="have">I have a backup</button>',
  ],
};
function hello(kind) {
  const d = $('hi'),
    [title, text, body, foot] = scene[kind]();
  d.dataset.kind = kind;
  d.innerHTML = `<div class="hi-top"><img src="icon-180.png" width="84" height="84" alt=""><h2 id="hih" tabindex="-1" autofocus>${title}</h2>${text ? `<p>${text}</p>` : ''}</div><div class="hi-mid">${body}</div><div class="hi-foot">${foot}</div>`;
  if (!d.open) {
    d.classList.remove('bye');
    d.showModal();
    document.documentElement.classList.add('lock');
  }
}
async function bye() {
  const d = $('hi');
  if (!d.open) return;
  pref.set('welcomed', '1');
  if (!calm()) {
    d.classList.add('bye');
    await wait(220);
  }
  d.close();
}
$('hi').onclose = () => {
  document.documentElement.classList.remove('lock');
  $('hi').classList.remove('bye');
  render();
};
$('hi').oncancel = e => {
  e.preventDefault();
  bye();
};
$('hi').onclick = async e => {
  const b = e.target.closest('[data-hi]');
  if (!b) return;
  const a = b.dataset.hi;
  if (a === 'save') {
    if (await backup()) {
      hello('move');
      $('hi').querySelector('[data-hi=save]')?.focus({ preventScroll: true, focusVisible: byKey });
    }
  } else if (a === 'copy')
    try {
      await navigator.clipboard.writeText(location.href);
      b.textContent = 'Copied. Paste it in Safari';
    } catch {
      b.textContent = location.href;
    }
  else if (a === 'have') $('file').click();
  else {
    await bye();
    if (a === 'start') feedback.tap();
  }
};
// Shown once, and never to someone who already has a log.
function firstRun() {
  if (!ready || pref.get('welcomed')) return;
  if (rows.length || store.odd) return pref.set('welcomed', '1');
  if (!HOME.ios) return;
  hello(HOME.app ? 'app' : 'add');
}
