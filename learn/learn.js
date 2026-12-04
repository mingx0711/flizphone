import * as utils from '../utils/index.js';
import { QUIZ_TYPES } from '../utils/quiz.js';
let currentVocabIndex = null;
let vocabList = [];
let currentQuizWord = null;
let currentLanguage;
let wordToSpeak;
let latinMedieval = false;
let currentQuizDefinition = null;
let quizType = null;
let isPairCorrect = null;
let filteredVocabList = []
let currentStep = null;
let currentQuizNo = 0;
let wordToTest = "";
let recordHistory = [];
let correctCount = 0;
let totalCountYet = 0;
let totalNoCount = 0;
let currentTest;
let focusOption;
let conjToTest;
let shouldSpeak = false;
let correctConj;
let wrongVocabs = [];
let learningQueue = [];
let currentSpellingReview = null;
let hasStartedLearning = false;
let hasFinishedLearning = false;
let hasFinishedLearning = false;
const DEBUG_LEARN = false;
const traceLearn = (...args) => {
  if (DEBUG_LEARN) {
    console.log('[learn]', ...args);
  }
};
const FOCUS_EMPTY = '&#9734';
const FOCUS_FILLED = '&#11088';
const langMap = {
  de: 'German',
  es: 'Spanish',
  fr: 'French',
  it: 'Italian',
  en: 'English',
  pt: 'Portuguese',
  ru: 'Russian',
  zh: 'Chinese',
  ja: 'Japanese',
  ko: 'Korean',
  ar: 'Arabic',
  nl: 'Dutch',
  sv: 'Swedish',
  no: 'Norwegian',
  da: 'Danish',
  fi: 'Finnish',
  pl: 'Polish',
  tr: 'Turkish',
  el: 'Greek',
  he: 'Hebrew',
  hi: 'Hindi',
  bn: 'Bengali',
  la: 'Latin',
  vi: 'Vietnamese',
  id: 'Indonesian',
  ms: 'Malay',
  th: 'Thai',
  ro: 'Romanian',
  cs: 'Czech',
  hu: 'Hungarian',
  sk: 'Slovak',
  bg: 'Bulgarian',
  uk: 'Ukrainian',
  fa: 'Persian',
  sw: 'Swahili',
};
const nameToAbbr = Object
  .entries(langMap)                      // [[ 'de','German'], …]
  .reduce((acc, [k, v]) => {
    acc[v.toLowerCase()] = k;
    return acc;
  }, {});
function loadVoices() {
  return new Promise(resolve => {
    let voices = speechSynthesis.getVoices();
    if (voices.length) return resolve(voices);
    speechSynthesis.onvoiceschanged = () => resolve(speechSynthesis.getVoices());
  });
}
function convertToAbbr(name) {
  return nameToAbbr[name.toLowerCase()] || name;
}
function normalizeLanguage(language) {
  return utils.convertToAbbr(language || '').toLowerCase().split(/[-_]/)[0];
}
function getVocabLanguage(vocab) {
  return normalizeLanguage(vocab.language || vocab.book);
}
const requestedLanguage = normalizeLanguage(new URLSearchParams(window.location.search).get('language'));
function getSpeechLang(code) {
  const langMap = {
    "de": "de-DE",     // German
    "fr": "fr-FR",     // French
    "it": "it-IT",     // Italian
    "es": "es-ES",     // Spanish
    "en": "en-US",     // English (US)
    "en-gb": "en-GB",  // English (UK)
    "zh": "zh-CN",     // Chinese (Simplified)
    "zh-tw": "zh-TW",  // Chinese (Traditional)
    "ja": "ja-JP",     // Japanese
    "ko": "ko-KR",     // Korean
    "ru": "ru-RU",     // Russian
    "la": "it-IT"      // Latin fallback (to Italian)
  };
  return langMap[code.toLowerCase()] || "en-US"; // Default fallback
}
document.addEventListener('DOMContentLoaded', async function () {
  const githubTokenStorageKey = 'flixToolGitHubToken';
  const githubTokenInput = document.getElementById('githubToken');
  githubTokenInput.value = localStorage.getItem(githubTokenStorageKey) || '';
  githubTokenInput.addEventListener('input', function () {
    try {
      if (githubTokenInput.value) {
        localStorage.setItem(githubTokenStorageKey, githubTokenInput.value);
      } else {
        localStorage.removeItem(githubTokenStorageKey);
      }
    } catch (error) {
      console.error('Could not save the GitHub token locally:', error);
      document.getElementById('githubCommitStatus').textContent = 'Could not save the token in this browser.';
    }
  });
  document.addEventListener('DOMContentLoaded', async function () {
    const githubTokenStorageKey = 'flixToolGitHubToken';
    const githubTokenInput = document.getElementById('githubToken');
    githubTokenInput.value = localStorage.getItem(githubTokenStorageKey) || '';
    githubTokenInput.addEventListener('input', function () {
      try {
        if (githubTokenInput.value) {
          localStorage.setItem(githubTokenStorageKey, githubTokenInput.value);
        } else {
          localStorage.removeItem(githubTokenStorageKey);
        }
      } catch (error) {
        console.error('Could not save the GitHub token locally:', error);
        document.getElementById('githubCommitStatus').textContent = 'Could not save the token in this browser.';
      }
    });
    document.getElementById('vocabFlashcard').style.display = 'none';
    document.getElementById('quizContainer').style.display = 'none';
    document.getElementById('trueFalseContainer').style.display = 'none';
    document.getElementById('nextButton').style.display = 'none';
    chrome.storage.local.get(['selectedBG'], function (result) {
      if (result.selectedBG) {
        utils.changeBG(result.selectedBG);
      }
    });
    chrome.storage.sync.get("medievalPronunciation", (data) => {
      if (data.medievalPronunciation === undefined) {
        data.medievalPronunciation = false; // Default to medieval
      }
      latinMedieval = data.medievalPronunciation;
    });
    try {
      await populateBookSelector();
    } catch (error) {
      console.error('Could not load vocabulary:', error);
      document.getElementById('progressLabel').textContent = 'Could not load vocabulary. Refresh the page to try again.';
      document.getElementById('bookSelector').disabled = true;
      document.getElementById('start').disabled = true;
      return;
    }
    try {
      await populateBookSelector();
    } catch (error) {
      console.error('Could not load vocabulary:', error);
      document.getElementById('progressLabel').textContent = 'Could not load vocabulary. Refresh the page to try again.';
      document.getElementById('bookSelector').disabled = true;
      document.getElementById('start').disabled = true;
      return;
    }
    const selector = document.getElementById("bookSelector");
    if (!selector.options.length) {
      document.getElementById('progressLabel').textContent = 'No vocabulary is available for this language.';
      selector.disabled = true;
      document.getElementById('start').disabled = true;
      return;
    }
    function updateProgress() {
      const book = selector.value;
      if (!selector.options.length) {
        document.getElementById('progressLabel').textContent = 'No vocabulary is available for this language.';
        selector.disabled = true;
        document.getElementById('start').disabled = true;
        return;
      }
      function updateProgress() {
        const book = selector.value;
        if (book) {
          chrome.storage.local.get('vocabList', function (data) {
            if (data.vocabList) {
              const filteredVocabList = data.vocabList.filter(vocab =>
                vocab.book === selector.value &&
                (!requestedLanguage || getVocabLanguage(vocab) === requestedLanguage)
              );
              const filteredVocabList = data.vocabList.filter(vocab =>
                vocab.book === selector.value &&
                (!requestedLanguage || getVocabLanguage(vocab) === requestedLanguage)
              );

              const total = filteredVocabList.length;
              if (total === 0) return;

              // Define your colors for levels
              const levelColors = [
                '#cccccc', // 0 - unseen
                '#f9b0cfff', // 1 - red
                '#fbe2b6ff', // 2 - orange
                '#fffbc7ff', // 3 - yellow
                '#aeffaeff', // 4 - green
                '#bddeffff', // 5 - blue
                '#b691c9ff', // 6 - purple
                '#f1cd00ff'  // 7 - gold
              ];

              // Clear previous bars
              const container = document.getElementById("progressContainer");
              container.querySelectorAll('.progressSegment').forEach(el => el.remove());

              // Count how many words are at or above each level
              const counts = Array(8).fill(0);
              filteredVocabList.forEach(vocab => {
                const level = Math.min(vocab.learnedTime, 7);
                for (let i = 1; i <= level; i++) counts[i]++;
              });

              // Draw stacked progress bars
              for (let i = 1; i < counts.length; i++) {
                const percent = (counts[i] / total) * 100;
                const bar = document.createElement("div");
                bar.className = "progressSegment";
                bar.style.position = "absolute";
                bar.style.left = "0";
                bar.style.top = "0";
                bar.style.height = "100%";
                bar.style.width = percent + "%";
                bar.style.backgroundColor = levelColors[i];
                bar.style.zIndex = i;
                bar.style.opacity = 0.9;
                container.appendChild(bar);
              }
              const minTime = Math.min(...filteredVocabList.map(item => item.learnedTime ?? 0));
              const learnedCount = filteredVocabList.filter(vocab => vocab.learnedTime > minTime).length;
              const learnedCount = filteredVocabList.filter(vocab => vocab.learnedTime > minTime).length;
              //console.log(counts)
              let revisedCount = 0;
              for (let i = 2; i <= 8; i++) {
                revisedCount += parseInt(counts[i]) || 0;
              }
              const count = "learned & revised: " + revisedCount + " / learned: " + learnedCount + " / total: " + filteredVocabList.length;
              document.getElementById("progressLabel").textContent = count + " ";
              for (let i = 0; i < minTime; i++) {
                document.getElementById("progressLabel").textContent += '⭐';
              }
            }
          });
        }
      }

      selector.addEventListener("change", updateProgress);

      chrome.storage.local.get('vocabList', function (data) {
        if (Array.isArray(data.vocabList)) {
          if (Array.isArray(data.vocabList)) {
            vocabList = data.vocabList;
          }
        });

      updateProgress()
      const startLearning = () => {
        traceLearn('startLearning called', { hasStartedLearning, currentStep });
        traceLearn('startLearning called', { hasStartedLearning, currentStep });
        if (hasStartedLearning) {
          traceLearn('startLearning blocked: already started');
          return;
        }
        hasStartedLearning = true;
        traceLearn('startLearning: begin queue generation');

        focusOption = document.querySelector('input[name="focusOption"]:checked')?.value || 'newest';
        focusOption = document.querySelector('input[name="focusOption"]:checked')?.value || 'newest';
        const selectedCollection = selector.value;

        traceLearn('startLearning: selected collection', selectedCollection);
        generateLearningQueue(selectedCollection);
      };
      document.getElementById('start').addEventListener('click', startLearning);

      document.getElementById('nextButton').addEventListener('click', function () {
        currentStep += 1;
        updateStepCounter()
        showNextLearningStep();
      });

      document.getElementById('redo').addEventListener('click', function () {
        document.getElementById('nextAfterIncorrectButton').style.display = "None"
        document.getElementById('showTestResult').style.display = "None"

        filteredVocabList = filteredVocabList.filter(item => wrongVocabs.includes(item.word));
        ////////console.log(filteredVocabList)
        currentQuizNo = 0;
        wordToTest = "";
        recordHistory = [];
        correctCount = 0;
        totalNoCount = filteredVocabList.length;
        totalCountYet = 0;
        currentTest;
        wrongVocabs = [];
        showNextItem();
      });

      document.getElementById('nextAfterIncorrectButton').addEventListener('click', function () {
        document.getElementById('incorrectMessage').style.display = 'none';
        document.getElementById('correctDefinition').style.display = 'none';
        document.getElementById('nextAfterIncorrectButton').style.display = 'none';
        showNextLearningStep();
      });

      document.getElementById('focusButton').addEventListener('click', function () {
        toggleCurrentWordFocus();
      });

      document.querySelectorAll('.quiz-option').forEach(button => {
        button.addEventListener('click', function () {
          checkAnswer(button);
        });
      });
      document.getElementById('correctDefinition').style.display = 'none';
      document.getElementById('trueButton').addEventListener('click', function () {
        checkTrueFalse(true);
      });

      document.getElementById('falseButton').addEventListener('click', function () {
        checkTrueFalse(false);
      });

      const checkButton = document.getElementById('checkButton');
      const answerInput = document.getElementById('answer');
      if (checkButton && answerInput) {
        checkButton.addEventListener('click', function () {
          checkSpelling();
        });
        answerInput.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') {
            e.preventDefault();
            checkSpelling();
          }
        });
      }

      document.getElementById('commitVocabButton').addEventListener('click', async function () {
        const tokenInput = document.getElementById('githubToken');
        const status = document.getElementById('githubCommitStatus');
        const commitButton = document.getElementById('commitVocabButton');
        const token = tokenInput.value.trim();
        if (!token) {
          status.textContent = 'Enter a GitHub token to commit the vocabulary.';
          return;
        }

        commitButton.disabled = true;
        status.textContent = 'Committing vocabulary progress...';
        try {
          localStorage.setItem(githubTokenStorageKey, token);
          const { vocabList: updatedVocabList } = await chrome.storage.local.get('vocabList');
          if (!Array.isArray(updatedVocabList)) {
            throw new Error('The updated vocabulary list is unavailable.');
          }
          const commit = await commitVocabToGitHub(updatedVocabList, token);
          status.textContent = `Committed successfully (${commit.sha.slice(0, 7)}).`;
        } catch (error) {
          console.error('Could not commit vocabulary to GitHub:', error);
          status.textContent = error.message || 'Could not commit vocabulary to GitHub.';
        } finally {
          commitButton.disabled = false;
        }
      });

      document.getElementById('forgetGithubToken').addEventListener('click', function () {
        const status = document.getElementById('githubCommitStatus');
        try {
          localStorage.removeItem(githubTokenStorageKey);
          githubTokenInput.value = '';
          status.textContent = 'Saved token removed from this browser.';
        } catch (error) {
          console.error('Could not remove the saved GitHub token:', error);
          status.textContent = 'Could not remove the saved token from this browser.';
        }
      });

    }
);
  let currentFocus;

  function getWordMatchIndex(arr, wordObj) {
    if (!Array.isArray(arr) || !wordObj) return -1;
    let index = arr.findIndex(item =>
      item.word === wordObj.word &&
      item.book === wordObj.book &&
      item.definition === wordObj.definition
    );
    if (index === -1) {
      index = arr.findIndex(item =>
        item.word === wordObj.word &&
        item.book === wordObj.book
      );
    }
    return index;
  }

  function updateFocusButtonForWord(wordObj) {
    const focusButton = document.getElementById('focusButton');
    if (!focusButton) return;
    focusButton.innerHTML = wordObj?.focus === true ? FOCUS_FILLED : FOCUS_EMPTY;
  }

  function toggleCurrentWordFocus() {
    const currentWordObj = learningQueue[currentStep]?.word;
    if (!currentWordObj) return;

    const nextFocusValue = (currentWordObj.focus != null) ? (!currentWordObj.focus) : true;
    console.log("Toggling focus for word:", currentWordObj.word, "New focus value:", nextFocusValue);
    currentWordObj.focus = nextFocusValue;
    updateFocusButtonForWord(currentWordObj);

    const inMemoryIndex = getWordMatchIndex(vocabList, currentWordObj);
    if (inMemoryIndex !== -1) {
      vocabList[inMemoryIndex].focus = nextFocusValue;
    }

    chrome.storage.local.get('vocabList', function (data) {
      if (!data.vocabList) return;
      let storedList = data.vocabList;
      const storedIndex = getWordMatchIndex(storedList, currentWordObj);
      if (storedIndex === -1) return;
      storedList[storedIndex].focus = nextFocusValue;
      chrome.storage.local.set({ vocabList: storedList }, function () { });
    });
  }

  function sampleWords(words, count) {
    const shuffled = words.slice();
    shuffleArray(shuffled);
    return shuffled.slice(0, count);
  }

  function selectWordsForFocus(words, selectedFocus) {
    const unlearnedWords = words.filter(word => !(Number(word.learnedTime) > 0));
    const highestLearnedTime = words.reduce(
      (highest, word) => Math.max(highest, Number(word.learnedTime) || 0),
      0
    );
    const nextLearnedTime = highestLearnedTime > 1
      ? highestLearnedTime - 1
      : highestLearnedTime;
    const learnedWords = words.filter(word => Number(word.learnedTime) === nextLearnedTime && nextLearnedTime > 0);

    if (selectedFocus === 'revise') {
      return sampleWords(learnedWords, 4);
    }
    if (selectedFocus === 'random') {
      const unlearnedCount = learnedWords.length === 0 ? 4 : 3;
      const selectedUnlearnedWords = sampleWords(unlearnedWords, Math.min(unlearnedCount, unlearnedWords.length));
      const selectedWords = [
        ...selectedUnlearnedWords,
        ...sampleWords(learnedWords, 4 - selectedUnlearnedWords.length)
      ];
      shuffleArray(selectedWords);
      return selectedWords;
    }

    const selectedLearnedWords = sampleWords(learnedWords, Math.min(2, learnedWords.length));
    const newestWords = unlearnedWords.slice().reverse().slice(0, 5 - selectedLearnedWords.length);
    return [
      ...newestWords,
      ...selectedLearnedWords
    ];
    function sampleWords(words, count) {
      const shuffled = words.slice();
      shuffleArray(shuffled);
      return shuffled.slice(0, count);
    }

    function selectWordsForFocus(words, selectedFocus) {
      const unlearnedWords = words.filter(word => !(Number(word.learnedTime) > 0));
      const highestLearnedTime = words.reduce(
        (highest, word) => Math.max(highest, Number(word.learnedTime) || 0),
        0
      );
      const nextLearnedTime = highestLearnedTime > 1
        ? highestLearnedTime - 1
        : highestLearnedTime;
      const learnedWords = words.filter(word => Number(word.learnedTime) === nextLearnedTime && nextLearnedTime > 0);

      if (selectedFocus === 'revise') {
        return sampleWords(learnedWords, 4);
      }
      if (selectedFocus === 'random') {
        const unlearnedCount = learnedWords.length === 0 ? 4 : 3;
        const selectedUnlearnedWords = sampleWords(unlearnedWords, Math.min(unlearnedCount, unlearnedWords.length));
        const selectedWords = [
          ...selectedUnlearnedWords,
          ...sampleWords(learnedWords, 4 - selectedUnlearnedWords.length)
        ];
        shuffleArray(selectedWords);
        return selectedWords;
      }

      const selectedLearnedWords = sampleWords(learnedWords, Math.min(2, learnedWords.length));
      const newestWords = unlearnedWords.slice().reverse().slice(0, 5 - selectedLearnedWords.length);
      return [
        ...newestWords,
        ...selectedLearnedWords
      ];
    }
    async function generateLearningQueue(bookSelected) {
      traceLearn('generateLearningQueue start', { bookSelected });
      const wordQuizCounts = {};
      const wordQuizTypeCounts = {};
      learningQueue = [];

      function addQuizToQueue(targetQueue, type, wordObj) {
        const word = wordObj.word;
        const maxQuizAppearances = 5;
        if ((wordQuizCounts[word] || 0) < maxQuizAppearances) {
          targetQueue.push({ type, word: wordObj });
          wordQuizCounts[word] = (wordQuizCounts[word] || 0) + 1;
          if (!wordQuizTypeCounts[word]) {
            wordQuizTypeCounts[word] = {};
          }
          wordQuizTypeCounts[word][type] = (wordQuizTypeCounts[word][type] || 0) + 1;
          return true;
        }
        return false;
      }

      function getEligibleQuizTypes(wordObj) {
        const quizTypes = [
          QUIZ_TYPES.DEFINITION,
          QUIZ_TYPES.WORD,
          QUIZ_TYPES.TRUE_FALSE_DEFINITION,
          QUIZ_TYPES.LISTENING,
          QUIZ_TYPES.SPELLING
        ];

        if (utils.hasPronounciation(wordObj)) {
          quizTypes.push(QUIZ_TYPES.PRONUNCIATION);
        }
        if (utils.hasGender(wordObj)) {
          console.log(wordObj.word + " has gender: " + wordObj.gender);
          quizTypes.push(QUIZ_TYPES.GENDER);
        }
        if (utils.hasVerbFormSpelling(wordObj)) {
          quizTypes.push(QUIZ_TYPES.VERB_FORM_SPELLING);
        }
        if (utils.hasGermanPhraseSpelling(wordObj)) {
          quizTypes.push(QUIZ_TYPES.GERMAN_PHRASE_SPELLING);
        }
        if (utils.hasReflexive(wordObj)) {
          quizTypes.push(QUIZ_TYPES.REFLEXIVE);
        }
        if (utils.hasFixedConnection(wordObj)) {
          quizTypes.push(QUIZ_TYPES.FIXED_CONNECTION);
        }
        return quizTypes;
      }

      function pickQuizTypeForWord(wordObj) {
        const word = wordObj.word;
        const eligibleQuizTypes = getEligibleQuizTypes(wordObj);
        const quizCounts = wordQuizTypeCounts[word] || {};
        const pickLeastUsedType = quizTypes => {
          const lowestUsage = Math.min(...quizTypes.map(type => quizCounts[type] || 0));
          const leastUsedTypes = quizTypes.filter(type => (quizCounts[type] || 0) === lowestUsage);
          return leastUsedTypes[Math.floor(Math.random() * leastUsedTypes.length)];
        };

        const selectedType = pickLeastUsedType(eligibleQuizTypes);
        if (selectedType === QUIZ_TYPES.REFLEXIVE && eligibleQuizTypes.length > 1 && Math.random() < 0.5) {
          return pickLeastUsedType(eligibleQuizTypes.filter(type => type !== QUIZ_TYPES.REFLEXIVE));
        }
        return selectedType;
      }

      function getFlashcardBatches(words) {
        const batches = [];
        let index = 0;

        while (index < words.length) {
          const batchSize = Math.min(4, words.length - index);
          batches.push(words.slice(index, index + batchSize));
          index += batchSize;
        }

        return batches;
      }

      function buildQuizQueueForBatch(batchWords) {
        const batchQuizQueue = [];
        const minimumQuizzesPerWord = 2;
        const targetQuizCount = batchWords.length === 4 ? 6 : batchWords.length * minimumQuizzesPerWord;

        batchWords.forEach(wordObj => {
          if (utils.hasFixedConnection(wordObj)) {
            addQuizToQueue(batchQuizQueue, QUIZ_TYPES.FIXED_CONNECTION, wordObj);
          }
          const remainingQuizzes = utils.hasFixedConnection(wordObj) ? minimumQuizzesPerWord - 1 : minimumQuizzesPerWord;
          for (let i = 0; i < remainingQuizzes; i++) {
            addQuizToQueue(batchQuizQueue, pickQuizTypeForWord(wordObj), wordObj);
          }
        });

        const extraWords = batchWords.slice();
        shuffleArray(extraWords);
        let extraIndex = 0;
        while (batchQuizQueue.length < targetQuizCount && extraWords.length > 0) {
          const wordObj = extraWords[extraIndex % extraWords.length];
          const added = addQuizToQueue(batchQuizQueue, pickQuizTypeForWord(wordObj), wordObj);
          extraIndex++;

          if (!added && extraIndex > extraWords.length * 2) {
            break;
          }
        }

        shuffleArray(batchQuizQueue);
        return batchQuizQueue;
      }

      function buildFinalQuizQueue(words) {
        const finalQuizQueue = [];

        words.forEach(wordObj => {
          if (utils.hasFixedConnection(wordObj)) {
            addQuizToQueue(finalQuizQueue, QUIZ_TYPES.FIXED_CONNECTION, wordObj);
          }
          const remainingQuizzes = utils.hasFixedConnection(wordObj) ? 1 : 2;
          for (let i = 0; i < remainingQuizzes; i++) {
            addQuizToQueue(finalQuizQueue, pickQuizTypeForWord(wordObj), wordObj);
          }
        });

        shuffleArray(finalQuizQueue);
        return finalQuizQueue;
      }

      await chrome.storage.local.get('vocabList', function (data) {
        if (!Array.isArray(data.vocabList)) {
          document.getElementById('vocabFlashcard').textContent = 'Could not load vocabulary. Refresh the page to try again.';
          document.getElementById('vocabFlashcard').style.display = 'block';
          hasStartedLearning = false;
          return;
        }

        vocabList = data.vocabList;
        currentVocabIndex = -1;
        if (!Array.isArray(data.vocabList)) {
          document.getElementById('vocabFlashcard').textContent = 'Could not load vocabulary. Refresh the page to try again.';
          document.getElementById('vocabFlashcard').style.display = 'block';
          hasStartedLearning = false;
          return;
        }

        vocabList = data.vocabList;
        currentVocabIndex = -1;

        if (!bookSelected) {
          traceLearn('generateLearningQueue stopped: no collection selected');
          document.getElementById('vocabFlashcard').textContent = 'Select a collection before starting.';
          hasStartedLearning = false;
          return;
        }
        const selectedLanguage = requestedLanguage || normalizeLanguage(bookSelected);
        const collectionVocabList = vocabList.filter(vocab => vocab.book === bookSelected);
        const mismatchedLanguageWords = selectedLanguage
          ? collectionVocabList.filter(vocab => getVocabLanguage(vocab) !== selectedLanguage)
          : [];
        filteredVocabList = collectionVocabList.filter(vocab => {
          if (!selectedLanguage) return true;
          return getVocabLanguage(vocab) === selectedLanguage;
        });
        traceLearn('generateLearningQueue filtered words', {
          selectedCollection: bookSelected,
          selectedLanguage: selectedLanguage || 'unknown',
          excludedMismatchedLanguageCount: mismatchedLanguageWords.length,
          excludedExamples: mismatchedLanguageWords.slice(0, 10).map(({ word, language }) => ({ word, language })),
          matchingWords: filteredVocabList.length,
          availableBooks: [...new Set(vocabList.map(vocab => vocab.book))],
          languages: filteredVocabList.reduce((counts, vocab) => {
            const language = vocab.language || 'missing';
            counts[language] = (counts[language] || 0) + 1;
            return counts;
          }, {})
        });
        filteredVocabList = selectWordsForFocus(filteredVocabList, focusOption);
        ////console.log(filteredVocabList)
        totalNoCount = filteredVocabList.length;
        if (filteredVocabList.length < 4) {
          document.getElementById('vocabFlashcard').textContent = "Not enough vocabulary in this collection to start.";
          document.getElementById('vocabFlashcard').style.display = 'block';
          hasStartedLearning = false;
          return;
        }
        document.getElementById('vocabFlashcard').style.display = 'none';
        document.getElementById('start').style.display = 'none';
        document.getElementById('nextButton').style.display = 'none';
        document.getElementById('stepCounter').style.display = '';
        document.getElementById('initContainer').style.display = 'none';
        document.getElementById('bookSelector').style.display = 'none';
        document.getElementById('quizContainer').style.display = '';
        currentLanguage = utils.detectLanguage(filteredVocabList);
        if (!bookSelected) {
          traceLearn('generateLearningQueue stopped: no collection selected');
          document.getElementById('vocabFlashcard').textContent = 'Select a collection before starting.';
          hasStartedLearning = false;
          return;
        }
        const selectedLanguage = requestedLanguage || normalizeLanguage(bookSelected);
        const collectionVocabList = vocabList.filter(vocab => vocab.book === bookSelected);
        const mismatchedLanguageWords = selectedLanguage
          ? collectionVocabList.filter(vocab => getVocabLanguage(vocab) !== selectedLanguage)
          : [];
        filteredVocabList = collectionVocabList.filter(vocab => {
          if (!selectedLanguage) return true;
          return getVocabLanguage(vocab) === selectedLanguage;
        });
        traceLearn('generateLearningQueue filtered words', {
          selectedCollection: bookSelected,
          selectedLanguage: selectedLanguage || 'unknown',
          excludedMismatchedLanguageCount: mismatchedLanguageWords.length,
          excludedExamples: mismatchedLanguageWords.slice(0, 10).map(({ word, language }) => ({ word, language })),
          matchingWords: filteredVocabList.length,
          availableBooks: [...new Set(vocabList.map(vocab => vocab.book))],
          languages: filteredVocabList.reduce((counts, vocab) => {
            const language = vocab.language || 'missing';
            counts[language] = (counts[language] || 0) + 1;
            return counts;
          }, {})
        });
        filteredVocabList = selectWordsForFocus(filteredVocabList, focusOption);
        ////console.log(filteredVocabList)
        totalNoCount = filteredVocabList.length;
        if (filteredVocabList.length < 4) {
          document.getElementById('vocabFlashcard').textContent = "Not enough vocabulary in this collection to start.";
          document.getElementById('vocabFlashcard').style.display = 'block';
          hasStartedLearning = false;
          return;
        }
        document.getElementById('vocabFlashcard').style.display = 'none';
        document.getElementById('start').style.display = 'none';
        document.getElementById('nextButton').style.display = 'none';
        document.getElementById('stepCounter').style.display = '';
        document.getElementById('initContainer').style.display = 'none';
        document.getElementById('bookSelector').style.display = 'none';
        document.getElementById('quizContainer').style.display = '';
        currentLanguage = utils.detectLanguage(filteredVocabList);

        filteredVocabList.forEach(wordObj => {
          wordQuizCounts[wordObj.word] = 0;
          wordQuizTypeCounts[wordObj.word] = {};
        });
        const flashcardBatches = getFlashcardBatches(filteredVocabList);
        filteredVocabList.forEach(wordObj => {
          wordQuizCounts[wordObj.word] = 0;
          wordQuizTypeCounts[wordObj.word] = {};
        });
        const flashcardBatches = getFlashcardBatches(filteredVocabList);

        flashcardBatches.forEach(batchWords => {
          batchWords.forEach(wordObj => {
            learningQueue.push({ type: 'flashcard', word: wordObj });
          });
          flashcardBatches.forEach(batchWords => {
            batchWords.forEach(wordObj => {
              learningQueue.push({ type: 'flashcard', word: wordObj });
            });

            const batchQuizQueue = buildQuizQueueForBatch(batchWords);
            learningQueue.push(...batchQuizQueue);
          });
          const batchQuizQueue = buildQuizQueueForBatch(batchWords);
          learningQueue.push(...batchQuizQueue);
        });

        const finalQuizQueue = buildFinalQuizQueue(filteredVocabList);
        //learningQueue.push(...finalQuizQueue);
        const finalQuizQueue = buildFinalQuizQueue(filteredVocabList);
        //learningQueue.push(...finalQuizQueue);
        currentStep = 0;
        traceLearn('generateLearningQueue ready', {
          queueLength: learningQueue.length,
          selectedWords: filteredVocabList.length,
          selectedCollection: bookSelected
        });
        showNextLearningStep();
        console.log("Generated learning queue:", learningQueue);
      });
    }
    function showNextLearningStep() {
      updateStepCounter();
      const nextButton = document.getElementById('nextButton');
      const speakQuiz = document.getElementById('speakQuiz');
      const spellingContainer = document.getElementById('SpellingContainer');

      if (nextButton) {
        nextButton.style.display = 'none';
      }
      if (speakQuiz) {
        speakQuiz.style.display = 'none';
      }
      if (spellingContainer) {
        spellingContainer.style.display = 'none';
      }

      // If queue is empty, finish
      ////////console.log("CurrentStep is" + currentStep)
      if (currentStep >= learningQueue.length) {
        endTest().catch(error => {
          console.error('Could not save learning progress:', error);
          const completionMessage = document.getElementById('donzo');
          completionMessage.classList.remove('positive');
          completionMessage.classList.add('negative');
          completionMessage.querySelector('.header').textContent = 'Could not save progress';
          completionMessage.querySelector('p').textContent = 'Your learning progress could not be saved. Refresh the page and try again.';
          document.getElementById('githubCommitControls').style.display = 'none';
          completionMessage.style.display = 'block';
        });
        endTest().catch(error => {
          console.error('Could not save learning progress:', error);
          const completionMessage = document.getElementById('donzo');
          completionMessage.classList.remove('positive');
          completionMessage.classList.add('negative');
          completionMessage.querySelector('.header').textContent = 'Could not save progress';
          completionMessage.querySelector('p').textContent = 'Your learning progress could not be saved. Refresh the page and try again.';
          document.getElementById('githubCommitControls').style.display = 'none';
          completionMessage.style.display = 'block';
        });
        return;
      }
      const step = learningQueue[currentStep];
      traceLearn('showNextLearningStep -> step', { type: step?.type, word: step?.word?.word });
      //quizStyle8();
      switch (step.type) {
        case QUIZ_TYPES.DEFINITION:
          quizStyle1()
          break;

        case QUIZ_TYPES.WORD:
          quizStyle2()
          break;

        case QUIZ_TYPES.TRUE_FALSE_DEFINITION:
          quizStyle3()
          break;

        case QUIZ_TYPES.GENDER:
          quizStyle5()
          break;

        case QUIZ_TYPES.PRONUNCIATION:
          quizStyle4()
          break;

        case QUIZ_TYPES.INFLECTION:
          quizStyle6()
          break;
        case QUIZ_TYPES.GROUP:
          quizStyle7()
          break;
        case QUIZ_TYPES.LISTENING:
          quizStyle8()
          break;
        case QUIZ_TYPES.SPELLING:
          quizStyle9()
          break;
        case QUIZ_TYPES.VERB_FORM_SPELLING:
          quizStyle10()
          break;
        case QUIZ_TYPES.GERMAN_PHRASE_SPELLING:
          quizStyle11()
          break;
        case QUIZ_TYPES.REFLEXIVE:
          quizStyle12()
          break;
        case QUIZ_TYPES.FIXED_CONNECTION:
          quizStyle13()
          break;
        case "flashcard":
          showNextVocab()
          break;

        default:
          // handle unknown step type
          //////console.warn("Unknown step type:", step.type);
          break;
      }
    }
    function showNextVocab() {
      document.getElementById('quizContainer').style.display = 'none';
      document.getElementById('trueFalseContainer').style.display = 'none';
      document.getElementById('incorrectMessage').style.display = 'none';
      document.getElementById('nextAfterIncorrectButton').style.display = 'none';
      document.getElementById('nextButton').style.display = '';
      correctDefinition.style.display = 'None';

      const vocabFlashcard = document.getElementById('vocabFlashcard');
      let wordDiv = document.getElementById('wordDiv');
      let defDiv = document.getElementById('defDiv');
      let bookDiv = document.getElementById('bookDiv');
      let pronounDiv = document.getElementById('pronounDiv');
      let genderDiv = document.getElementById('genderDiv');
      let infoDiv = document.getElementById('infoDiv');
      let infoDivTwo = document.getElementById('infoDivTwo');

      let etymDiv = document.getElementById('etymDiv');
      let tipsDiv = document.getElementById('tipsDiv');
      let usageDiv = document.getElementById('usageDiv');
      let word;
      let definition;
      let wordObj = learningQueue[currentStep].word;
      infoDiv.textContent = "";
      infoDivTwo.textContent = "";
      updateFocusButtonForWord(wordObj);
      ////////console.log(wordObj)
      word = wordObj.word
      definition = wordObj.definition;
      wordDiv.setAttribute('role', 'button');
      wordDiv.setAttribute('tabindex', '0');
      wordDiv.setAttribute('aria-label', 'Play pronunciation for ' + word);
      wordDiv.onclick = () => utils.speakWord(currentLanguage, wordObj.word, latinMedieval);
      wordDiv.onkeydown = event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); wordDiv.click(); } };
      const textLength = value => String(value || '').trim().length;
      const scaleForLength = (length, sweetSpot, min = 0.82, max = 1.28) =>
        Math.max(min, Math.min(max, Math.sqrt(sweetSpot / Math.max(1, length))));
      const wordScale = scaleForLength(textLength(word), 12, 0.78, 1.28);
      const definitionScale = scaleForLength(textLength(definition), 36, 0.82, 1.2);
      wordDiv.style.fontSize = `clamp(2.2rem, ${12 * wordScale}vw, 4.6rem)`;
      defDiv.style.fontSize = `clamp(1.8rem, ${4.3 * definitionScale}vh, 4.0rem)`;
      const book = wordObj.book || '';
      if (wordObj.gender) {
        const gender = wordObj.gender;
        genderDiv.textContent = gender
        if (gender == utils.GenderType.masculine) { genderDiv.style.color = 'blue'; }
        if (gender == utils.GenderType.FEMININE) { genderDiv.style.color = "#BD4028"; }
        if (gender == utils.GenderType.neuter) { genderDiv.style.color = 'green'; }


      } else {
        genderDiv.textContent = ""
      }
      if (wordObj.language) {
        switch (wordObj.language) {
          case 'de':
            if (wordObj.conjugation) {
              console.log(wordObj.conjugation)
              infoDiv.textContent = "past participle:  " + wordObj.conjugation.past_participle ?? '';
              infoDivTwo.textContent = "auxiliary:  " + wordObj.conjugation.auxiliary ?? '';
            }
            break;
          case 'la':
            console.log(wordObj.conjugations)
            if (wordObj.conjugations && wordObj.conjugations.group) {
              infoDiv.textContent = "group:" + wordObj.conjugations.group
            }
        }
      }
      const flashcardGrammar = [];
      if (utils.isReflexive(wordObj)) {
        flashcardGrammar.push('reflexive');
      }
      if (utils.hasFixedConnection(wordObj)) {
        flashcardGrammar.push(`used with: ${wordObj.fixedConnections[0]}`);
      }
      if (flashcardGrammar.length > 0) {
        infoDivTwo.textContent = [infoDivTwo.textContent, ...flashcardGrammar]
          .filter(Boolean)
          .join(' | ');
      }

      if (wordObj.pronounciation) {
        const pronoun = wordObj.pronounciation;
        pronounDiv.textContent = pronoun;
      } else {
        pronounDiv.textContent = ""
      }
      wordDiv.innerHTML = word.bold();
      defDiv.textContent = definition;
      if (bookDiv) bookDiv.textContent = book;
      if (wordObj.etym) {
        const etymText = wordObj.etym;
        etymDiv.textContent = etymText.replace(/\.mw[\s\S]*\}/, '');
        etymDiv.textContent = etymDiv.textContent.replace('undefined', '');
        const etymScale = scaleForLength(textLength(etymDiv.textContent), 100, 0.85, 1.18);
        etymDiv.style.fontSize = `clamp(0.9rem, ${4 * etymScale}vw, 1.3rem)`;
      } else {
        etymDiv.textContent = ""
      }
      if (utils.getLanguageTips(wordObj)) {
        tipsDiv.style.display = '';
        tipsDiv.textContent = utils.getLanguageTips(wordObj);
      } else {
        tipsDiv.textContent = "";

      }

      usageDiv.innerHTML = '';
      if (wordObj.usage) {
        usageDiv.style.fontSize = `clamp(1.1rem, ${2.3 * definitionScale}vh, 3.0rem)`;

        usageDiv.style.backgroundColor = '#f0f0f0';
        usageDiv.innerHTML = wordObj.usage;
      }
      document.getElementById('quizContainer').style.display = 'none';
      vocabFlashcard.style.display = 'block';
    }
    function queueQuizzesForWord(wordObj) {
      const quizTypes = vocabQuizMap[wordObj.word];
      quizTypes.forEach(qtype => {
        learningQueue.push({ type: qtype, word: wordObj });
      });
    }
    function quizStyle8() {
      const correctVocab = learningQueue[currentStep].word;
      utils.ClearPageForQuizContainer();
      utils.showNextAndAutoplay();

      const speakQuiz = document.getElementById('speakQuiz');
      if (speakQuiz) {
        speakQuiz.style.display = 'block';
      }
      console.log(speakQuiz.style.display)
      const eligibleVocab = utils.getEligibleVocabs(filteredVocabList);
      if (eligibleVocab.length < 1) {
        showNextVocab();
        return;
      }
      currentQuizWord = correctVocab.word;
      wordToSpeak = currentQuizWord;

      quizType = 'Listening';
      utils.setUp8Quiz(correctVocab, eligibleVocab, latinMedieval);
      currentTest = { quizStyle: "Pronounciation", vocab: correctVocab.word, book: correctVocab.book };
    }
    async function populateBookSelector() {
      const result = await chrome.storage.local.get('vocabList');
      const vocabList = Array.isArray(result.vocabList) ? result.vocabList : [];
      const bookList = [...new Set(vocabList
        .filter(vocab => !requestedLanguage || getVocabLanguage(vocab) === requestedLanguage)
        .map(vocab => vocab.book)
        .filter(Boolean))];
      bookList.forEach(book => {
        const option = document.createElement('option');
        option.textContent = book;
        option.value = book;
        document.getElementById('bookSelector').add(option);
      });
      const firstBook = bookList[0];
      if (firstBook) {
        document.getElementById('bookSelector').value = firstBook;
      }
      const result = await chrome.storage.local.get('vocabList');
      const vocabList = Array.isArray(result.vocabList) ? result.vocabList : [];
      const bookList = [...new Set(vocabList
        .filter(vocab => !requestedLanguage || getVocabLanguage(vocab) === requestedLanguage)
        .map(vocab => vocab.book)
        .filter(Boolean))];
      bookList.forEach(book => {
        const option = document.createElement('option');
        option.textContent = book;
        option.value = book;
        document.getElementById('bookSelector').add(option);
      });
      const firstBook = bookList[0];
      if (firstBook) {
        document.getElementById('bookSelector').value = firstBook;
      }
    }

    function showNextItem() {
      if (currentQuizNo >= filteredVocabList.length) {
        document.getElementById("donzo").style.display = 'block';
        document.getElementById("quizContainer").style.display = 'none';
        document.getElementById('trueFalseContainer').style.display = 'none';
      } else {
        document.getElementById('nextButton').style.display = 'none';
        document.getElementById('quizContainer').style.display = 'none';
        document.getElementById('trueFalseContainer').style.display = 'none';
        const focusQuizMap = {
          gender: [quizStyle5],
          pronounciation: [quizStyle4],
          inflection: [quizStyle6, quizStyle7],
          definition: [quizStyle1, quizStyle2, quizStyle3, quizStyle8, quizStyle9]
        };
        const allQuizStyles = [quizStyle1, quizStyle2, quizStyle3, quizStyle4, quizStyle5, quizStyle6, quizStyle7, quizStyle8, quizStyle9];
        if (focusQuizMap[currentFocus]) {
          const quizStyles = focusQuizMap[currentFocus];
          // Pick one at random if multiple styles
          const randomIndex = Math.floor(Math.random() * quizStyles.length);
          quizStyles[randomIndex]();
        } else {
          // No focus: pick any quiz stypeat random
          const randomIndex = Math.floor(Math.random() * allQuizStyles.length);
          allQuizStyles[randomIndex]();
        }
      }
    }
    function updateStepCounter() {
      const total = learningQueue.length;
      const current = Math.min(currentStep + 1, total);
      document.getElementById('currentStepNum').textContent = current;
      document.getElementById('totalStepNum').textContent = total;
      document.getElementById('sessionProgressFill').style.width = (total ? current / total * 100 : 0) + '%';
    }
    function quizStyle1() {
      currentSpellingReview = null;
      shouldSpeak = true;
      const correctVocab = learningQueue[currentStep].word;
      currentQuizWord = correctVocab.word;
      wordToSpeak = correctVocab.word;
      utils.setupDefQuiz(correctVocab, filteredVocabList)
      currentTest = { quizStyle: "Ask for definition", vocab: correctVocab.word, book: correctVocab.book };
    }
    function quizStyle2() {
      currentSpellingReview = null;
      shouldSpeak = true;
      const correctVocab = learningQueue[currentStep].word;
      currentQuizWord = correctVocab.word;
      wordToSpeak = correctVocab.word;

      currentQuizDefinition = correctVocab.definition;
      utils.setupWordQuiz(correctVocab, filteredVocabList)
      currentTest = { quizStyle: "Ask for word", vocab: correctVocab.word, book: correctVocab.book };
    }

    function quizStyle3() {
      currentSpellingReview = null;
      const correctVocab = learningQueue[currentStep].word;
      shouldSpeak = false;
      currentQuizWord = correctVocab.word;
      currentQuizDefinition = correctVocab.definition;
      quizType = 'truefalse';

      isPairCorrect = Math.random() < 0.5;

      if (!isPairCorrect) {
        let incorrectVocab;
        do {
          const randomIndex = Math.floor(Math.random() * filteredVocabList.length);
          incorrectVocab = filteredVocabList[randomIndex];
        } while (incorrectVocab.word === currentQuizWord);
        currentQuizDefinition = incorrectVocab.definition;
      }
      utils.setupTFQuiz(correctVocab, currentQuizWord, currentQuizDefinition)
    }
    function quizStyle4() {
      currentSpellingReview = null;
      ////////console.log("4, ask for pronounciation")
      quizType = "pronounciation"

      const correctVocab = learningQueue[currentStep].word;
      shouldSpeak = true;
      if (!utils.checkEligible(correctVocab, utils.hasPronounciation, false)) {
        currentVocabIndex--;
        return showNextItem();
      }
      currentQuizWord = correctVocab.word;
      wordToSpeak = correctVocab.word;

      currentQuizDefinition = correctVocab.pronounciation;
      if (currentQuizDefinition == "") {
        if (learningQueue[currentStep - 1].type === QUIZ_TYPES.WORD) {
          quizStyle1();
          return;
        } else if (learningQueue[currentStep - 1].type === QUIZ_TYPES.DEFINITION) {
          quizStyle3();
          return;
        } else if (learningQueue[currentStep - 1].type === QUIZ_TYPES.TRUE_FALSE_DEFINITION) {
          quizStyle2();
          return;
        } else {
          quizStyle3();
          return;
        }
      } else {
        utils.setUpPronounciationQuiz(correctVocab, utils.getEligibleVocabs(filteredVocabList, utils.hasPronounciation, false, correctVocab.word.length))
      }


    }
    function quizStyle5() {
      currentSpellingReview = null;
      quizType = "gender"
      ////////console.log("5, ask for gender")
      const correctVocab = learningQueue[currentStep].word;
      shouldSpeak = false;
      if (!utils.checkEligible(correctVocab, utils.hasGender, false)) {
        if (learningQueue[currentStep - 1].type === QUIZ_TYPES.WORD) {
          quizStyle1();
          return;
        } else if (learningQueue[currentStep - 1].type === QUIZ_TYPES.DEFINITION) {
          quizStyle3();
          return;
        } else if (learningQueue[currentStep - 1].type === QUIZ_TYPES.TRUE_FALSE_DEFINITION) {
          quizStyle2();
          return;
        } else {
          quizStyle2();
          return;
        }
      }
      currentQuizWord = correctVocab.word;
      currentQuizDefinition = correctVocab.gender;
      quizType = 'truefalse';
      isPairCorrect = Math.random() < 0.5;
      if (!isPairCorrect) {
        var incorrectVocab = utils.LanguageGenderMap[correctVocab.language || correctVocab.book || currentLanguage].filter(item => item !== currentQuizDefinition);
        //////console.log(incorrectVocab)
        currentQuizDefinition = utils.getRandomElement(incorrectVocab);
      }
      utils.setupTFQuiz(correctVocab, currentQuizWord, currentQuizDefinition)
    }

    function quizStyle9() {
      currentSpellingReview = null;
      shouldSpeak = true;
      const correctVocab = learningQueue[currentStep].word;
      currentQuizWord = correctVocab.word;
      wordToSpeak = correctVocab.word;
      utils.setupSpellingQuiz(correctVocab)
      currentTest = { quizStyle: "Ask for spelling", vocab: correctVocab.word, book: correctVocab.book };
    }

    function getRandomWordFromConjugations(conjugations, commonWordsList = []) {
      let fields = Object.keys(conjugations);
      const filteredFields = fields.filter(field => (field !== 'pos') && (field !== 'type') && (field !== 'group') && (field !== 'group'));
      const randomField = filteredFields[Math.floor(Math.random() * filteredFields.length)];
      const subfields = Object.keys(conjugations[randomField]);
      let randomSubfield = subfields[Math.floor(Math.random() * subfields.length)];
      const words = conjugations[randomField][randomSubfield];
      const randomWord = words[Math.floor(Math.random() * words.length)];
      ////////console.log(randomField + ":" + randomSubfield + ":" + randomWord)
      if (randomWord == undefined) {
        return getRandomWordFromConjugations(conjugations, commonWordsList);
      }
      const isInAllSubfields = commonWordsList.includes(randomWord)
      if (randomWord.length <= 1 || randomWord == null || isInAllSubfields) {
        ////////console.log(randomWord + " is not not a wrong answer")
        return getRandomWordFromConjugations(conjugations, commonWordsList);
      } else {
        return randomWord;
      }
    }
    function findSubfieldsForWord(word, conjugations) {
      let wordSubfields = [];

      for (const field in conjugations) {
        if ((field !== 'pos') && (field !== 'type')) {
          for (const subfield in conjugations[field]) {
            if (conjugations[field][subfield].includes(word)) {
              wordSubfields.push({ field, subfield });
            }
          }
        }
      }
      let combinedSubfields = {};

      wordSubfields.forEach(item => {
        const field = item.field;
        const subfield = item.subfield;

        // Check if the field already exists in the object
        if (combinedSubfields[field]) {
          // If it exists, concatenate the subfields with "/"
          combinedSubfields[field] += "/" + subfield;
        } else {
          // Otherwise, just set the subfield for this field
          combinedSubfields[field] = subfield;
        }
      });

      return combinedSubfields;
    }

    function quizStyle6() {
      currentSpellingReview = null;
      shouldSpeak = false;

      const correctVocab = learningQueue[currentStep].word;
      if (!utils.checkEligible(correctVocab, utils.hasConjugations, false)) {
        return quizStyle2();
      }
      let result = utils.prepareOptionsForQuiz6(correctVocab);
      currentQuizWord = correctVocab.word;
      currentQuizDefinition = result[1];
      conjToTest = result[2];
      correctConj = currentQuizDefinition
      quizType = result[4];
      utils.prepareQuiz6(result[0], result[1], result[5]);
      wordToSpeak = currentQuizWord;

      currentTest = { quizStyle: (quizType == "6") ? "Give inflection, ask type of inflection" : "Ask for word group", vocab: correctVocab.word, book: correctVocab.book };

    }
    function quizStyle7() {
      currentSpellingReview = null;
      const correctVocab = learningQueue[currentStep].word;
      if (!utils.checkEligible(correctVocab, utils.hasConjugations, false)) {
        return quizStyle1();
      }
      const result = utils.prepareOptionsForQuizStyle7(correctVocab);
      currentQuizWord = correctVocab.word;
      currentQuizDefinition = result[1];
      quizType = '7';
      wordToTest = result[4];
      conjToTest = result[3];
      let options = result[0];
      correctConj = currentQuizDefinition;
      wordToSpeak = wordToTest;

      utils.setupQuiz7(options, currentQuizDefinition, result[2]);
    }
    function quizStyle10() {
      currentSpellingReview = null;
      shouldSpeak = true;
      nextButton.style.display = 'none';
      const correctVocab = learningQueue[currentStep].word;
      if (!utils.checkEligible(correctVocab, utils.hasVerbFormSpelling, false)) {
        return quizStyle2();
      }
      const quizData = utils.prepareVerbFormSpellingQuiz(correctVocab);
      if (!quizData) {
        return quizStyle2();
      }
      currentQuizWord = correctVocab.word;
      currentQuizDefinition = quizData.correctAnswer;
      currentSpellingReview = quizData.reviewText || null;
      quizType = quizData.quizType;
      wordToSpeak = currentQuizDefinition;
      utils.setupSpellingQuiz(correctVocab, {
        prompt: quizData.questionText,
        correctAnswer: currentQuizDefinition,
        hintText: quizData.hintText
      });
      currentTest = { quizStyle: quizData.testLabel, vocab: correctVocab.word, book: correctVocab.book };
    }
    function quizStyle11() {
      currentSpellingReview = null;
      shouldSpeak = true;
      const correctVocab = learningQueue[currentStep].word;
      const quizData = utils.prepareGermanPhraseSpellingQuiz(correctVocab);
      if (!quizData) {
        return quizStyle9();
      }
      currentQuizWord = correctVocab.word;
      currentQuizDefinition = quizData.correctAnswer;
      quizType = quizData.quizType;
      currentLanguage = correctVocab.language || utils.convertToAbbr(correctVocab.book);
      wordToSpeak = quizData.correctAnswer;
      utils.setupSpellingQuiz(correctVocab, {
        prompt: quizData.questionText,
        correctAnswer: quizData.correctAnswer
      });
      currentTest = { quizStyle: quizData.testLabel, vocab: correctVocab.word, book: correctVocab.book };
    }
    function quizStyle12() {
      currentSpellingReview = null;
      const correctVocab = learningQueue[currentStep].word;
      const isCorrect = utils.isReflexive(correctVocab);
      currentQuizWord = correctVocab.word;
      currentQuizDefinition = isCorrect ? 'reflexive' : 'not reflexive';
      quizType = 'reflexive';
      isPairCorrect = isCorrect;
      utils.setupTFQuiz(correctVocab, currentQuizWord, currentQuizDefinition, `Is "${correctVocab.word}" reflexive?`);
      currentTest = { quizStyle: 'Ask if reflexive', vocab: correctVocab.word, book: correctVocab.book };
    }
    function quizStyle13() {
      currentSpellingReview = null;
      const correctVocab = learningQueue[currentStep].word;
      const quizData = utils.prepareFixedConnectionSpellingQuiz(correctVocab);
      if (!quizData) return quizStyle2();
      currentQuizWord = correctVocab.word;
      currentQuizDefinition = quizData.correctAnswer;
      quizType = quizData.quizType;
      wordToSpeak = quizData.correctAnswer;
      utils.setupSpellingQuiz(correctVocab, {
        prompt: quizData.questionText,
        correctAnswer: quizData.correctAnswer
      });
      currentTest = { quizStyle: quizData.testLabel, vocab: correctVocab.word, book: correctVocab.book };
    }
    function checkAnswer(button) {
      const correctAnswer = document.getElementById('quizContainer').dataset.correctAnswer;
      utils.handleMultipleChoiceAnswer({
        button,
        correctAnswer,
        speakWord: () => utils.speakWord(currentLanguage, currentQuizWord, latinMedieval),
        onCorrect: () => {
          currentStep += 1;
          showNextLearningStep();
        },
        onIncorrect: () => {
          wrongVocabs.push(currentQuizWord);
        },
        reviewState: getAnswerReviewState(),
      });
    }

    function checkTrueFalse(isTrue) {
      utils.handleTrueFalseAnswer({
        isTrue,
        isPairCorrect,
        onCorrect: () => {
          currentStep += 1;
          showNextLearningStep();
        },
        onIncorrect: () => {
          wrongVocabs.push(currentQuizWord);
        },
        reviewState: getAnswerReviewState(),
      });
    }

    function shuffleArray(array) {
      for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
      }
    }

    async function commitVocabToGitHub(vocabList, token) {
      const apiUrl = 'https://api.github.com/repos/mingx0711/vocab.json';
      const headers = {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28'
      };
      const treeResponse = await fetch(`${apiUrl}/git/trees/main?recursive=1`, { headers });
      if (!treeResponse.ok) {
        const error = await treeResponse.json();
        throw new Error(error.message || `GitHub returned ${treeResponse.status} while reading the repository.`);
      }
      const tree = await treeResponse.json();
      const vocabFile = tree.tree.find(entry => entry.path === 'vocab.json' && entry.type === 'blob');
      if (!vocabFile) {
        throw new Error('Could not find vocab.json on the main branch.');
      }

      const json = JSON.stringify({ vocabList }, null, 2) + '\n';
      const bytes = new TextEncoder().encode(json);
      const base64Chunks = [];
      const chunkSize = 0x8000;
      for (let offset = 0; offset < bytes.length; offset += chunkSize) {
        base64Chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + chunkSize)));
      }

      const updateResponse = await fetch(`${apiUrl}/contents/vocab.json`, {
        method: 'PUT',
        headers: {
          ...headers,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: `Update vocabulary progress (${new Date().toISOString()})`,
          content: btoa(base64Chunks.join('')),
          sha: vocabFile.sha,
          branch: 'main'
        })
      });
      if (!updateResponse.ok) {
        const error = await updateResponse.json();
        throw new Error(error.message || `GitHub returned ${updateResponse.status} while updating vocab.json.`);
      }
      const result = await updateResponse.json();
      return result.commit;
    }

    function getLocalVocabularyStorage() {
      const localStorageArea = globalThis.browser?.storage?.local || globalThis.chrome?.storage?.local;
      if (!localStorageArea) {
        throw new Error('Local vocabulary storage is unavailable in this browser.');
      }
      return localStorageArea;
    }

    async function endTest() {
      if (hasFinishedLearning) return;
      hasFinishedLearning = true;

      async function commitVocabToGitHub(vocabList, token) {
        const apiUrl = 'https://api.github.com/repos/mingx0711/vocab.json';
        const headers = {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'X-GitHub-Api-Version': '2022-11-28'
        };
        const treeResponse = await fetch(`${apiUrl}/git/trees/main?recursive=1`, { headers });
        if (!treeResponse.ok) {
          const error = await treeResponse.json();
          throw new Error(error.message || `GitHub returned ${treeResponse.status} while reading the repository.`);
        }
        const tree = await treeResponse.json();
        const vocabFile = tree.tree.find(entry => entry.path === 'vocab.json' && entry.type === 'blob');
        if (!vocabFile) {
          throw new Error('Could not find vocab.json on the main branch.');
        }

        const json = JSON.stringify({ vocabList }, null, 2) + '\n';
        const bytes = new TextEncoder().encode(json);
        const base64Chunks = [];
        const chunkSize = 0x8000;
        for (let offset = 0; offset < bytes.length; offset += chunkSize) {
          base64Chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + chunkSize)));
        }

        const updateResponse = await fetch(`${apiUrl}/contents/vocab.json`, {
          method: 'PUT',
          headers: {
            ...headers,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            message: `Update vocabulary progress (${new Date().toISOString()})`,
            content: btoa(base64Chunks.join('')),
            sha: vocabFile.sha,
            branch: 'main'
          })
        });
        if (!updateResponse.ok) {
          const error = await updateResponse.json();
          throw new Error(error.message || `GitHub returned ${updateResponse.status} while updating vocab.json.`);
        }
        const result = await updateResponse.json();
        return result.commit;
      }

      function getLocalVocabularyStorage() {
        const localStorageArea = globalThis.browser?.storage?.local || globalThis.chrome?.storage?.local;
        if (!localStorageArea) {
          throw new Error('Local vocabulary storage is unavailable in this browser.');
        }
        return localStorageArea;
      }

      async function endTest() {
        if (hasFinishedLearning) return;
        hasFinishedLearning = true;
        document.getElementById("stepCounter").style.display = 'none'
        document.getElementById("quizContainer").style.display = 'none'
        document.getElementById("trueFalseContainer").style.display = 'none'

        const localStorageArea = getLocalVocabularyStorage();
        const { vocabList: storedVocabList } = await localStorageArea.get('vocabList');
        if (!Array.isArray(storedVocabList)) {
          throw new Error('Could not save learning progress: vocabulary list is unavailable');
        }
        const completedEntries = new Set();
        for (const word of filteredVocabList) {
          const identity = JSON.stringify([word.book, word.language, word.word, word.definition]);
          if (completedEntries.has(identity)) continue;
          completedEntries.add(identity);

          const index = getWordMatchIndex(storedVocabList, word);
          if (index === -1) {
            throw new Error(`Could not save learning progress for "${word.word}"`);
          }
          storedVocabList[index].learnedTime = (Number(storedVocabList[index].learnedTime) || 0) + 1;
        }
        await localStorageArea.set({ vocabList: storedVocabList });
        vocabList = storedVocabList;

        if (wrongVocabs.length >= 4) {
          document.getElementById("redo").style.display = '';
        } else {
          document.getElementById("redo").style.display = 'None';
        }
        document.getElementById("donzo").style.display = 'block';
      }

      function checkSpelling() {
        const spellingContainer = document.getElementById('SpellingContainer');
        const answerInput = document.getElementById('answer');
        const rawCorrect = spellingContainer?.dataset.correctAnswer || currentQuizWord || "";
        const inputValue = answerInput?.value || "";
        const displayUserAnswer = utils.normalizeSpelling(inputValue, currentLanguage);

        utils.handleSpellingAnswer({
          currentLanguage,
          rawCorrect,
          inputValue,
          displayUserAnswer,
          speakWord: () => utils.speakWord(currentLanguage, wordToSpeak || currentQuizWord, latinMedieval),
          onCorrect: () => {
            currentStep += 1;
            showNextLearningStep();
          },
          onIncorrect: () => {
            wrongVocabs.push(currentQuizWord);
          },
          reviewState: getAnswerReviewState(),
        });
      }
      function getAnswerReviewState() {
        return {
          currentQuizWord,
          currentQuizDefinition,
          quizType,
          wordToTest,
          conjToTest,
          currentSpellingReview,
          vocabList,
        };
      }
