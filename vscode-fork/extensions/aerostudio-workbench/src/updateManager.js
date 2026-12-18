const https = require('https');
const vscode = require('vscode');

const DEFAULT_FEED_URL = 'https://api.github.com/repos/STARKDFOREVER/AeroStudio/releases/latest';

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      headers: {
        'User-Agent': 'AeroStudio-IDE-Updater',
        'Accept': 'application/vnd.github+json'
      },
      timeout: 8000
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return resolve(fetchJson(res.headers.location));
      }
      let raw = '';
      res.on('data', chunk => { raw += chunk; });
      res.on('end', () => {
        if (res.statusCode !== 200) {
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        try {
          resolve(JSON.parse(raw));
        } catch (e) {
          reject(e);
        }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(new Error('timeout')); });
  });
}

function parseSemver(tag) {
  const m = String(tag || '').match(/(\d+)\.(\d+)\.(\d+)/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
}

function isNewer(remoteTag, localVersion) {
  const r = parseSemver(remoteTag);
  const l = parseSemver(localVersion);
  for (let i = 0; i < 3; i++) {
    if (r[i] > l[i]) return true;
    if (r[i] < l[i]) return false;
  }
  return false;
}

async function checkPrivateUpdateChannel(localVersion, silent = false) {
  const feedUrl = vscode.workspace.getConfiguration('aerostudio').get('updateFeedUrl') || DEFAULT_FEED_URL;
  try {
    const rel = await fetchJson(feedUrl);
    const tag = rel.tag_name || rel.version || '';
    const htmlUrl = rel.html_url || 'https://github.com/STARKDFOREVER/AeroStudio/releases/latest';
    const exeAsset = Array.isArray(rel.assets)
      ? rel.assets.find(a => /\.exe$/i.test(a.name || ''))
      : null;

    if (isNewer(tag, localVersion)) {
      const action = await vscode.window.showInformationMessage(
        `AeroStudio 私有更新通道发现新版本：${tag}（当前 v${localVersion}）`,
        exeAsset ? '下载 .exe 安装包' : '打开 Release 页面',
        '稍后'
      );
      if (action && action !== '稍后') {
        const target = exeAsset ? exeAsset.browser_download_url : htmlUrl;
        vscode.env.openExternal(vscode.Uri.parse(target));
      }
    } else if (!silent) {
      vscode.window.showInformationMessage(`AeroStudio 当前已是最新版本（v${localVersion}，远程最新 ${tag || '未知'}）。`);
    }
  } catch (err) {
    if (!silent) {
      vscode.window.showWarningMessage(`检查私有更新通道失败（${err.message}），请检查网络或 aerostudio.updateFeedUrl 配置。`);
    }
  }
}

module.exports = {
  DEFAULT_FEED_URL,
  checkPrivateUpdateChannel,
  isNewer
};
