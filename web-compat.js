(function () {
  // Lightweight browser compatibility for pages that normally run as an extension.
  const values = new Map();
  const learnedTimeStorageKey = 'flixToolLearnedTimeOverrides';
  let vocabPromise;

  function getVocabKey(vocab) {
    return JSON.stringify([vocab.book, vocab.language, vocab.word, vocab.definition]);
  }

  function loadVocab() {
    if (!vocabPromise) {
      vocabPromise = fetch('https://raw.githubusercontent.com/mingx0711/vocab.json/main/vocab.json')
        .then(response => {
          if (!response.ok) throw new Error('Could not load the vocabulary repository');
          return response.json();
        })
        .then(data => {
          const vocabList = Array.isArray(data) ? data : data.vocabList;
          if (!Array.isArray(vocabList)) {
            throw new Error('The vocabulary repository does not contain a vocabList array');
          }
          const learnedTimeOverrides = JSON.parse(localStorage.getItem(learnedTimeStorageKey) || '{}');
          return vocabList.map(vocab => {
            const key = getVocabKey(vocab);
            return Object.prototype.hasOwnProperty.call(learnedTimeOverrides, key)
              ? { ...vocab, learnedTime: learnedTimeOverrides[key] }
              : vocab;
          });
        });
    }
    return vocabPromise;
  }

  function saveLearnedTimeOverrides(vocabList) {
    const learnedTimeOverrides = {};
    vocabList.forEach(vocab => {
      if (Number.isFinite(Number(vocab.learnedTime))) {
        learnedTimeOverrides[getVocabKey(vocab)] = Number(vocab.learnedTime);
      }
    });
    localStorage.setItem(learnedTimeStorageKey, JSON.stringify(learnedTimeOverrides));
  }

  async function defaults() {
    const vocabList = values.get('vocabList') || await loadVocab();
    return {
      vocabList,
      bookList: [...new Set(vocabList.map(word => word.book).filter(Boolean))]
    };
  }

  async function getValues(keys) {
    if (keys == null) return { ...(await defaults()), ...Object.fromEntries(values) };
    if (typeof keys === 'string') keys = [keys];
    if (Array.isArray(keys)) {
      const all = await defaults();
      return Object.fromEntries(keys.map(key => [key, values.has(key) ? values.get(key) : all[key]]));
    }
    if (typeof keys === 'object') {
      const all = await defaults();
      return Object.fromEntries(Object.entries(keys).map(([key, fallback]) => [
        key,
        values.has(key) ? values.get(key) : (all[key] ?? fallback)
      ]));
    }
    return {};
  }

  const local = {
    get(keys, callback) {
      const result = getValues(keys);
      if (callback) result.then(callback);
      return result;
    },
    set(items, callback) {
      for (const [key, value] of Object.entries(items)) {
        values.set(key, value);
        if (key === 'vocabList' && Array.isArray(value)) {
          saveLearnedTimeOverrides(value);
        }
      }
      if (callback) callback();
      return Promise.resolve();
    },
    remove(keys, callback) {
      for (const key of Array.isArray(keys) ? keys : [keys]) values.delete(key);
      if (callback) callback();
      return Promise.resolve();
    }
  };

  window.chrome = window.chrome || {};
  window.chrome.storage = {
    local,
    sync: {
      get(keys, callback) {
        const result = typeof keys === 'string' ? { [keys]: false }
          : Array.isArray(keys) ? Object.fromEntries(keys.map(key => [key, false]))
            : { ...(keys || {}) };
        if (callback) callback(result);
        return Promise.resolve(result);
      },
      set(_items, callback) {
        if (callback) callback();
        return Promise.resolve();
      }
    }
  };
  window.chrome.tabs = {
    create({ url }) { window.open(url, '_blank', 'noopener'); }
  };
})();
