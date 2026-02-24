function setStatus(msg) {
    document.getElementById('status').textContent = msg;
}

document.addEventListener('DOMContentLoaded', async () => {
    const proxyInput = document.getElementById('proxyInput');
    const scheme = document.getElementById('scheme');

    const saved = await chrome.storage.local.get(['proxyLine', 'scheme']);
    if (saved.proxyLine) proxyInput.value = saved.proxyLine;
    if (saved.scheme) scheme.value = saved.scheme;

    document.getElementById('applyBtn').addEventListener('click', async () => {
        const proxyLine = proxyInput.value.trim();
        const selectedScheme = scheme.value || 'http';

        await chrome.storage.local.set({ proxyLine, scheme: selectedScheme });

        // Tell background to apply now
        await chrome.runtime.sendMessage({ type: 'APPLY_PROXY' });
        setStatus('Applied.');
    });

    document.getElementById('disableBtn').addEventListener('click', async () => {
        await chrome.runtime.sendMessage({ type: 'DISABLE_PROXY' });
        setStatus('Disabled (system/default).');
    });

    document.getElementById('clearBtn').addEventListener('click', async () => {
        await chrome.storage.local.remove(['proxyLine', 'scheme']);
        await chrome.runtime.sendMessage({ type: 'DISABLE_PROXY' });
        proxyInput.value = '';
        scheme.value = 'http';
        setStatus('Cleared + disabled.');
    });
});