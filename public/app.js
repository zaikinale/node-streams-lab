const els = {
  mediaList: document.getElementById('media-list'),
  mediaCount: document.getElementById('media-count'),
  nowPlaying: document.getElementById('now-playing'),
  videoPlayer: document.getElementById('video-player'),
  audioPlayer: document.getElementById('audio-player'),
  filesList: document.getElementById('files-list'),
  filesCount: document.getElementById('files-count'),
  selectedCounter: document.getElementById('selected-counter'),
  archiveForm: document.getElementById('archive-form'),
  selectAllBtn: document.getElementById('select-all-btn'),
  clearAllBtn: document.getElementById('clear-all-btn'),
};

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function updateSelectedCounter() {
  const count = els.filesList.querySelectorAll('input[name="files"]:checked').length;
  els.selectedCounter.textContent = `Выбрано: ${count}`;
}

function selectMedia(item, buttonEl) {
  els.mediaList.querySelectorAll('.media-item').forEach((btn) => {
    btn.classList.toggle('is-active', btn === buttonEl);
  });

  const streamUrl = `/api/stream/${encodeURIComponent(item.name)}`;
  const isAudio = item.mimeType.startsWith('audio/');

  els.nowPlaying.textContent = `STREAM // ${item.name} (${item.mimeType})`;

  if (isAudio) {
    els.videoPlayer.pause();
    els.videoPlayer.removeAttribute('src');
    els.videoPlayer.classList.remove('is-visible');

    els.audioPlayer.classList.add('is-visible');
    els.audioPlayer.src = streamUrl;
    els.audioPlayer.play().catch(() => {});
  } else {
    els.audioPlayer.pause();
    els.audioPlayer.removeAttribute('src');
    els.audioPlayer.classList.remove('is-visible');

    els.videoPlayer.classList.add('is-visible');
    els.videoPlayer.src = streamUrl;
    els.videoPlayer.play().catch(() => {});
  }
}

async function initMedia() {
  try {
    const res = await fetch('/api/media');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const items = await res.json();

    els.mediaCount.textContent = `${items.length} items`;

    if (!items.length) {
      els.mediaList.innerHTML = '<p class="muted">Папка media/ пуста.</p>';
      return;
    }

    els.mediaList.innerHTML = '';
    items.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'media-item';

      const nameSpan = document.createElement('span');
      nameSpan.textContent = item.name;

      const metaSpan = document.createElement('span');
      metaSpan.className = 'meta';
      metaSpan.textContent = formatSize(item.size);

      btn.append(nameSpan, metaSpan);
      btn.addEventListener('click', () => selectMedia(item, btn));
      els.mediaList.appendChild(btn);
    });
  } catch (err) {
    els.mediaList.innerHTML = `<p class="muted">Ошибка загрузки медиа: ${err.message}</p>`;
  }
}

async function initFiles() {
  try {
    const res = await fetch('/api/files');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const files = await res.json();

    els.filesCount.textContent = `${files.length} files`;

    if (!files.length) {
      els.filesList.innerHTML = '<p class="muted">Папка files/ пуста.</p>';
      return;
    }

    els.filesList.innerHTML = '';
    files.forEach((file, index) => {
      const label = document.createElement('label');
      label.className = 'file-row';
      label.htmlFor = `archive-file-${index}`;

      const left = document.createElement('div');
      left.className = 'file-left';

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.name = 'files';
      checkbox.value = file.name;
      checkbox.id = `archive-file-${index}`;
      checkbox.className = 'file-checkbox';
      checkbox.addEventListener('change', updateSelectedCounter);

      const nameSpan = document.createElement('span');
      nameSpan.className = 'file-name';
      nameSpan.textContent = file.name;

      left.append(checkbox, nameSpan);

      const sizeSpan = document.createElement('span');
      sizeSpan.className = 'file-size';
      sizeSpan.textContent = formatSize(file.size);

      label.append(left, sizeSpan);
      els.filesList.appendChild(label);
    });

    updateSelectedCounter();
  } catch (err) {
    els.filesList.innerHTML = `<p class="muted">Ошибка загрузки файлов: ${err.message}</p>`;
  }
}

els.selectAllBtn.addEventListener('click', () => {
  els.filesList.querySelectorAll('input[name="files"]').forEach((cb) => {
    cb.checked = true;
  });
  updateSelectedCounter();
});

els.clearAllBtn.addEventListener('click', () => {
  els.filesList.querySelectorAll('input[name="files"]').forEach((cb) => {
    cb.checked = false;
  });
  updateSelectedCounter();
});

els.archiveForm.addEventListener('submit', (event) => {
  const checkedCount = els.filesList.querySelectorAll('input[name="files"]:checked').length;
  if (checkedCount === 0) {
    event.preventDefault();
    els.selectedCounter.textContent = 'Выберите хотя бы 1 файл';
  }
});

initMedia();
initFiles();