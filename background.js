function parseProxyLine(line, defaultScheme = 'http') {
    line = (line || '').trim();
    if (!line) return null;

    // URL form e.g. http://user:pass@host:port
    if (/^[a-zA-Z]+:\/\//.test(line)) {
        const u = new URL(line);
        const out = {
            scheme: (u.protocol || `${defaultScheme}:`).replace(':', ''),
            host: u.hostname,
            port: u.port ? Number(u.port) : undefined,
            username: u.username ? decodeURIComponent(u.username) : undefined,
            password: u.password ? decodeURIComponent(u.password) : undefined
        };
        if (!out.host || !out.port) throw new Error('Proxy URL must include host and port');
        return out;
    }

    // ip:port or ip:port:user:pass
    const parts = line.split(':');
    if (parts.length === 2) {
        const [host, port] = parts;
        return { scheme: defaultScheme, host, port: Number(port) };
    }
    if (parts.length >= 4) {
        const host = parts[0];
        const port = Number(parts[1]);
        const username = parts[2];
        const password = parts.slice(3).join(':'); // allow ':' in password
        return { scheme: defaultScheme, host, port, username, password };
    }

    throw new Error('Bad proxy format. Use ip:port or ip:port:user:pass or http://user:pass@ip:port');
}

async function getSavedProxy() {
    const { proxyLine, scheme } = await chrome.storage.local.get(['proxyLine', 'scheme']);
    if (!proxyLine) return null;
    return parseProxyLine(proxyLine, scheme || 'http');
}

async function applyProxy() {
    const proxy = await getSavedProxy();
    if (!proxy) {
        await disableProxy();
        return;
    }

    const config = {
        mode: 'fixed_servers',
        rules: {
            singleProxy: {
                scheme: proxy.scheme || 'http',
                host: proxy.host,
                port: proxy.port
            },
            bypassList: ['<local>']
        }
    };

    chrome.proxy.settings.set({ value: config, scope: 'regular' }, () => {
        if (chrome.runtime.lastError) {
            console.error('proxy.settings.set error:', chrome.runtime.lastError.message);
        } else {
            console.log('Proxy applied:', config);
        }
    });
}

async function disableProxy() {
    return new Promise((resolve) => {
        chrome.proxy.settings.clear({ scope: 'regular' }, () => resolve());
    });
}

// Proxy auth (only if saved proxy includes user/pass)
chrome.webRequest.onAuthRequired.addListener(
    async (details, callback) => {
        if (!details.isProxy) return callback({}); // only proxy auth

        let proxy;
        try {
            proxy = await getSavedProxy();
        } catch {
            return callback({});
        }
        if (!proxy?.username || !proxy?.password) return callback({});

        return callback({
            authCredentials: { username: proxy.username, password: proxy.password }
        });
    },
    { urls: ['<all_urls>'] },
    ['asyncBlocking']
);

// Apply on install/startup
chrome.runtime.onInstalled.addListener(() => applyProxy());
chrome.runtime.onStartup.addListener(() => applyProxy());

// Apply/disable when popup requests it
chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === 'APPLY_PROXY') applyProxy();
    if (msg?.type === 'DISABLE_PROXY') disableProxy();
});