let cachedCss = null;
let isFetchingCss = false;
const STYLE_ID = 'custom-home-style-for-twitter';

/**
 * サイドバー非表示CSSを適用除外するパスかどうかを判定する関数
 * @param {string} pathname
 * @returns {boolean}
 */
function isExcludedPath(pathname) {
  return (
    pathname === '/' ||
    pathname === '/tos' ||
    pathname === '/privacy' ||
    pathname.startsWith('/messages') ||
    pathname.startsWith('/settings') ||
    pathname.startsWith('/i/')
  );
}

/**
 * 現在のURLをチェックし、必要に応じてCSSを適用・削除する関数
 */
async function updateStyles() {
  const pathname = window.location.pathname;
  // console.log('Hide-Sidebar: Current pathname:', pathname);

  // パスが特定の条件に合致する場合はCSSを削除
  if (isExcludedPath(pathname)) {
    const existingStyles = document.querySelectorAll(`#${STYLE_ID}`);
    if (existingStyles.length > 0) {
      existingStyles.forEach((el) => el.remove());
      console.log('Hide-Sidebar: Home CSS removed.');
    }
    return;
  }

  if (document.getElementById(STYLE_ID) || isFetchingCss) {
    return;
  }

  try {
    if (cachedCss === null) {
      isFetchingCss = true;
      const response = await fetch(chrome.runtime.getURL('styles/hide-sidebar.css'));
      cachedCss = await response.text();
      isFetchingCss = false;
    }

    // 非同期取得中にURLが遷移した場合や既に適用済みの場合はスキップ
    if (isExcludedPath(window.location.pathname) || document.getElementById(STYLE_ID)) {
      return;
    }

    const styleElement = document.createElement('style');
    styleElement.id = STYLE_ID;
    styleElement.textContent = cachedCss;
    document.head.appendChild(styleElement);
    console.log('Hide-Sidebar: Home CSS applied.');

  } catch (error) {
    isFetchingCss = false;
    console.error('Hide-Sidebar: Failed to fetch and apply CSS:', error);
  }
}

/**
 * ページの<head>内の<title>タグの変更・追加を監視するMutationObserver
 * 新UIでは<title>要素自体が複数追加・差し替えられるため、<head>を監視する
 */
const observer = new MutationObserver((mutations) => {
  const hasTitleMutation = mutations.some((mutation) => {
    if (
      mutation.target.nodeName === 'TITLE' ||
      mutation.target.parentElement?.nodeName === 'TITLE'
    ) {
      return true;
    }
    for (const node of mutation.addedNodes) {
      if (node.nodeName === 'TITLE') {
        return true;
      }
    }
    return false;
  });

  if (hasTitleMutation) {
    // console.log('Hide-Sidebar: Observer triggered! Title has changed.');
    updateStyles();
  }
});


/**
 * head（およびtitle）を探して監視を開始する関数
 * @returns {boolean} 成功すればtrue、失敗すればfalseを返す
 */
function tryStartObserver() {
  const headElement = document.head || document.querySelector('head');

  if (headElement) {
    console.log('Hide-Sidebar: ✅ Head element found. Starting title observer.');
    observer.observe(headElement, { childList: true, characterData: true, subtree: true });
    return true; // 監視開始に成功
  }

  return false; // headが見つからず失敗
}


/**
 * メインの処理
 */
function main() {
  // Navigation API / History遷移イベントでもURL変更を即時検知する
  if ('navigation' in window) {
    window.navigation.addEventListener('navigatesuccess', () => {
      updateStyles();
    });
  }
  window.addEventListener('popstate', () => {
    updateStyles();
  });

  // まず一度、監視の開始を試みる
  if (tryStartObserver()) {
    updateStyles(); // 成功したら、初回分のスタイル更新を実行
    return;
  }

  // 失敗した場合、headが見つかるまでリトライ処理を開始する
  console.log('Hide-Sidebar: Head not found, will retry every 500ms...');

  const retryInterval = setInterval(() => {
    // リトライで監視開始を試みる
    if (tryStartObserver()) {
      // 成功したら、インターバルを停止
      clearInterval(retryInterval);
      console.log('Hide-Sidebar: Retry successful. Observer started.');
      updateStyles(); // 成功したので、初回分のスタイル更新を実行
    }
  }, 500); // 500ミリ秒（0.5秒）ごとにリトライ

  // 念のため、10秒経っても見つからない場合はリトライを停止する（無限ループ防止）
  setTimeout(() => {
    clearInterval(retryInterval);
  }, 10000);
}

// 処理を開始
main();