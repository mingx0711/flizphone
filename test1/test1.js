import * as utils from '../utils/index.js';
let currentVocabIndex = -1;
let vocabList = [];
let currentQuizWord = null;
let currentQuizDefinition = null;
let quizType = null;
let eligibleForQuiz4 = false;
let eligibleForQuiz5 = false;
let eligibleForConjugation = false;
let shouldSpeak = false;
let latinMedieval = false;
let wordToSpeak;
let isPairCorrect = null;
let filteredVocabList = []
let totalNoCount = null;
let currentQuizNo = 0;
let currentTest;
let wordToTest = "";
let wrongVocabs = [];
let recordHistory = [];
let correctCount = 0;
let correctConj;
let currentLanguage;
let totalCountYet = 0;
let conjToTest;
let correctVocab;
let currentSpellingReview = null;
let quizChartInstance = null; // Add this at the top of your file (or outside the function)
let currentQuizBucket = null;
let redoUsesLastWrongQuizType = false;
let selectedTestBook = 'All collections';
const requestedLanguage = normalizeLanguage(new URLSearchParams(window.location.search).get('language'));

function normalizeLanguage(language) {
  return utils.convertToAbbr(language || '').toLowerCase().split(/[-_]/)[0];
}

function getVocabLanguage(vocab) {
  return normalizeLanguage(vocab.language || vocab.book);
}

document.addEventListener('DOMContentLoaded', async function () {
  document.getElementById('wrongCountDiv').style.display = 'none';
  document.getElementById('vocabFlashcard').style.display = 'none';
  document.getElementById('quizContainer').style.display = 'none';
  document.getElementById('trueFalseContainer').style.display = 'none';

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
  document.getElementById('end').style.display = 'none';

  document.getElementById('end').addEventListener('click', function () {

    endTest();
  });

  document.getElementById('redo').addEventListener('click', function () {
    document.getElementById('nextAfterIncorrectButton').style.display = "None"
    document.getElementById('showTestResult').style.display = "None"

    filteredVocabList = filteredVocabList.filter(item => wrongVocabs.includes(item.word));
    //////console.log(filteredVocabList)
    currentQuizNo = 0;
    wordToTest = "";
    recordHistory = [];
    correctCount = 0;
    totalNoCount = filteredVocabList.length;
    totalCountYet = 0;
    currentTest;
    wrongVocabs = [];
    currentVocabIndex = -1;
    redoUsesLastWrongQuizType = true;
    showNextItem();
  });

  document.getElementById('nextAfterIncorrectButton').addEventListener('click', function () {
    document.getElementById('incorrectMessage').style.display = 'none';
    document.getElementById('correctDefinition').style.display = 'none';
    document.getElementById('nextAfterIncorrectButton').style.display = 'none';
    showNextItem();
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

  selectedTestBook = await selectTestCollection();
  redoUsesLastWrongQuizType = false;
  document.getElementById('end').style.display = '';
  displayTests(selectedTestBook);
});
function getCurrentVocabEntry() {
  if (currentTest?.vocab) {
    return filteredVocabList.find(item =>
      item.word === currentTest.vocab &&
      item.book === currentTest.book
    ) || null;
  }
  return filteredVocabList[currentVocabIndex] || null;
}

function getStoredVocabMatch(list, vocab) {
  if (!Array.isArray(list) || !vocab) return null;
  return list.find(item =>
    item.word === vocab.word &&
    item.book === vocab.book &&
    item.definition === vocab.definition
  ) || list.find(item =>
    item.word === vocab.word &&
    item.book === vocab.book
  ) || null;
}

function persistCurrentWordErrorState(isCorrect) {
  const currentVocab = getCurrentVocabEntry();
  if (!currentVocab) return;

  chrome.storage.local.get('vocabList', function (data) {
    const storedList = data.vocabList || [];
    const storedMatch = getStoredVocabMatch(storedList, currentVocab);
    if (!storedMatch) return;

    if (isCorrect) {
      delete storedMatch.lastWrongQuizType;
    } else {
      storedMatch.lastWrongQuizType = currentQuizBucket || null;
    }

    currentVocab.lastWrongQuizType = storedMatch.lastWrongQuizType;
    chrome.storage.local.set({ vocabList: storedList }, function () { });
  });
}

function getQuizStylesForCurrentWord(allQuizStyles) {
  const currentVocab = getCurrentVocabEntry();
  if (!currentVocab) return allQuizStyles;

  if (currentVocab.lastWrongQuizType && Math.random() < 0.6) {
    return focusQuizMap[currentVocab.lastWrongQuizType] || allQuizStyles;
  }

  return allQuizStyles;
}

let focusQuizMap = {
  gender: [quizStyle5],
  pronunciation: [quizStyle4],
  inflection: [quizStyle6, quizStyle7],
  verbFormSpelling: [quizStyle10],
  germanPhraseSpelling: [quizStyle11],
  definition: [quizStyle1, quizStyle2, quizStyle3, quizStyle8],
  listeningMCQ: [quizStyle8],
};
function displayTests(bookSelected) {
  chrome.storage.local.get('vocabList', function (data) {
    if (data.vocabList) {
      vocabList = data.vocabList;
      currentVocabIndex = -1;
      if (vocabList.length < 4) {
        document.getElementById('vocabFlashcard').textContent = "Come back after there's more vocabs";
        return;
      }

      // Filter by book
      if (bookSelected === "All collections") {
        filteredVocabList = vocabList;
      } else {
        filteredVocabList = vocabList.filter(vocab => vocab.book === bookSelected);
      }

      if (requestedLanguage) {
        filteredVocabList = filteredVocabList.filter(vocab => getVocabLanguage(vocab) === requestedLanguage);
      }

      const coverageOptions = [
        filteredVocabList,
        filteredVocabList.filter(item => item.learnedTime > 0),
        filteredVocabList.filter(item => item.focus === true),
        filteredVocabList.filter(item => Boolean(item.lastWrongQuizType || item.lastError))
      ].filter(words => words.length >= 4);
      if (coverageOptions.length === 0) {
        document.getElementById('vocabFlashcard').textContent = "Not enough vocabulary to start a test.";
        document.getElementById('vocabFlashcard').style.display = 'block';
        return;
      }
      filteredVocabList = coverageOptions[Math.floor(Math.random() * coverageOptions.length)];

      shuffleArray(filteredVocabList);
      currentLanguage = filteredVocabList[0].language || utils.detectLanguage(filteredVocabList);
      //console.log(currentLanguage)
      eligibleForQuiz4 = (new Set(filteredVocabList.map(item => item.pronounciation)).size) > 3;
      if (!eligibleForQuiz4) {
        focusQuizMap.pronunciation = [quizStyle2];
      }
      eligibleForQuiz5 = (utils.LanguageGenderMap[filteredVocabList[0].language ? filteredVocabList[0].language : currentLanguage] || []).length > 1;
      if (!eligibleForQuiz5) {
        focusQuizMap.gender = [quizStyle1];
      }
      document.getElementById('wrongCountDiv').style.display = '';
      document.getElementById('quizContainer').style.display = '';
      totalNoCount = filteredVocabList.length;
      document.getElementById('wrongCountDiv').textContent = `"${currentQuizNo}" / ${totalNoCount}"`;
      document.getElementById('end').style.display = '';
      //console.log(filteredVocabList);

      showNextItem();
    }
  });
}

function selectTestCollection() {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get(['bookList', 'vocabList', 'lastBook'], result => {
      if (chrome.runtime.lastError) {
        reject(chrome.runtime.lastError);
        return;
      }
      const bookList = Array.isArray(result.bookList) ? result.bookList : [];
      const storedVocabList = Array.isArray(result.vocabList) ? result.vocabList : [];
      const matchingBook = requestedLanguage
        ? bookList.find(book => storedVocabList.some(vocab =>
          vocab.book === book && getVocabLanguage(vocab) === requestedLanguage
        ))
        : null;
      const selectedBook = matchingBook || (requestedLanguage
        ? 'All collections'
        : (result.lastBook === 'All collections' || bookList.includes(result.lastBook) ? result.lastBook : null) ||
          bookList[0] ||
          'All collections');
      resolve(selectedBook);
    });
  });
}
function showNextItem() {
  document.getElementById('wrongCountDiv').textContent = `${currentQuizNo} / ${totalNoCount}`;
  if (currentQuizNo >= filteredVocabList.length) {
    document.getElementById("donzo").style.display = 'block';
    document.getElementById("quizContainer").style.display = 'none';
    document.getElementById('trueFalseContainer').style.display = 'none';
  } else {
    document.getElementById('quizContainer').style.display = 'none';
    document.getElementById('trueFalseContainer').style.display = 'none';
    document.getElementById('SpellingContainer').style.display = 'none';

    currentVocabIndex++;
    console.log("Current vocab index: " + currentVocabIndex + " / " + filteredVocabList.length);
    if (currentVocabIndex === filteredVocabList.length) {
      endTest();
    }
    ////console.log("Current vocab index: " + currentVocabIndex);
    const allQuizStyles = [quizStyle1, quizStyle2, quizStyle3, quizStyle4, quizStyle5, quizStyle6, quizStyle7, quizStyle8, quizStyle10];
    if (!eligibleForQuiz4) {
      allQuizStyles.splice(allQuizStyles.indexOf(quizStyle4), 1)
    } if (!eligibleForQuiz5) {
      allQuizStyles.splice(allQuizStyles.indexOf(quizStyle5), 1)
    }

    const currentVocab = filteredVocabList[currentVocabIndex];
    if (utils.hasGermanPhraseSpelling(currentVocab)) {
      allQuizStyles.push(quizStyle11);
    }
    if (utils.hasReflexive(currentVocab)) {
      allQuizStyles.push(quizStyle12);
    }
    if (utils.hasFixedConnection(currentVocab)) {
      allQuizStyles.push(quizStyle13);
    }
    const redoQuizStyles = redoUsesLastWrongQuizType && currentVocab?.lastWrongQuizType
      ? focusQuizMap[currentVocab.lastWrongQuizType]
      : null;
    const quizStyles = redoQuizStyles?.length ? redoQuizStyles : getQuizStylesForCurrentWord(allQuizStyles);
    const availableQuizStyles = quizStyles.length > 1 && Math.random() < 0.5
      ? quizStyles.filter(style => style !== quizStyle12)
      : quizStyles;
    const randomIndex = Math.floor(Math.random() * availableQuizStyles.length);
    availableQuizStyles[randomIndex]();
  }
}

function quizStyle1() {
  currentQuizBucket = 'definition';
  utils.ClearPageForQuizContainer();
  utils.removeSnooze();
  const correctVocab = filteredVocabList[currentVocabIndex];
  wordToSpeak = correctVocab.word;
  if (!utils.checkEligible(correctVocab, () => true, false)) {
    currentVocabIndex--;
    return showNextItem();
  }
  currentQuizWord = correctVocab.word;
  utils.setupDefQuiz(correctVocab, filteredVocabList)
  currentTest = { quizStyle: "Ask for definition", vocab: correctVocab.word, book: correctVocab.book };

}
function quizStyle2() {
  currentQuizBucket = 'definition';
  utils.ClearPageForQuizContainer();
  utils.removeSnooze();
  shouldSpeak = true;

  const correctVocab = filteredVocabList[currentVocabIndex];
  //////console.log("quizStyle2 called for " + correctVocab);
  wordToSpeak = correctVocab.word;

  if (!utils.checkEligible(correctVocab, () => true, false)) {
    currentVocabIndex--;
    return showNextItem();
  }
  currentQuizWord = correctVocab.word;
  currentQuizDefinition = correctVocab.definition;
  quizType = 'word';

  // ////////console.log.log(currentQuizWord);
  utils.setupWordQuiz(correctVocab, filteredVocabList)
  currentTest = { quizStyle: "Ask for word", vocab: correctVocab.word, book: correctVocab.book };
}

function quizStyle3() {
  currentQuizBucket = 'definition';
  // Quiz Style 3: True or False
  const correctVocab = filteredVocabList[currentVocabIndex];
  //////console.log("quizStyle3 called for " + correctVocab);
  shouldSpeak = false;

  if (!utils.checkEligible(correctVocab, () => true, false)) {
    currentVocabIndex--;
    return showNextItem();
  }
  currentQuizWord = correctVocab.word;
  currentQuizDefinition = correctVocab.definition;
  quizType = 'truefalse';
  wordToSpeak = correctVocab.word;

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
  currentTest = { quizStyle: "True or False - definition", vocab: correctVocab.word, book: correctVocab.book };

}
function quizStyle4() {
  currentQuizBucket = 'pronunciation';

  utils.ClearPageForQuizContainer();
  utils.removeSnooze()
  shouldSpeak = true;

  const correctVocab = filteredVocabList[currentVocabIndex];
  if (!utils.checkEligible(correctVocab, utils.hasPronounciation, false)) {
    currentVocabIndex--;
    return showNextItem();
  }

  wordToSpeak = correctVocab.word;

  currentQuizWord = correctVocab.word;
  currentQuizDefinition = correctVocab.pronounciation;
  if (currentQuizDefinition == "") {
    quizStyle1();
  } else {
    utils.setUpPronounciationQuiz(correctVocab, utils.getEligibleVocabs(filteredVocabList, utils.hasPronounciation, false, correctVocab.word.length))
  }

  currentTest = { quizStyle: "Ask for pronounciation", vocab: correctVocab.word, book: correctVocab.book };

}
function quizStyle5() {
  currentQuizBucket = 'gender';

  utils.ClearPageForQuizContainer();
  utils.removeSnooze();
  shouldSpeak = false;

  const correctVocab = filteredVocabList[currentVocabIndex];
  ////console.log("quizStyle5 called for " + correctVocab.word);


  if (!utils.checkEligible(correctVocab, utils.hasGender, false)) {
    currentVocabIndex--;
    return showNextItem();
  }

  currentQuizWord = correctVocab.word;
  currentQuizDefinition = correctVocab.gender;
  quizType = 'truefalse';
  isPairCorrect = Math.random() < 0.5;
  wordToSpeak = correctVocab.word;

  if (!isPairCorrect) {
    var incorrectVocab = utils.LanguageGenderMap[correctVocab.language || correctVocab.book].filter(item => item !== currentQuizDefinition);
    currentQuizDefinition = utils.getRandomElement(incorrectVocab);
  }
  utils.setupTFQuiz(correctVocab, currentQuizWord, currentQuizDefinition)

  currentTest = { quizStyle: "Ask for gender", vocab: correctVocab.word, book: correctVocab.book };
}
function getRandomKeys(obj, count) {
  let keys = Object.keys(obj);
  let selectedKeys = [];
  for (let i = 0; i < count; i++) {
    let randomKey = keys[Math.floor(Math.random() * keys.length)];
    selectedKeys.push(randomKey);
  }
  return selectedKeys;
}
function getRandomElement(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}
function getRandomNumber(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
// Helper function to get random keys from an array
function getRandomKeysFromArray(array, count) {
  let shuffled = array.sort(() => 0.5 - Math.random());
  return shuffled.slice(0, count);
}

// Helper function to get random subfield from an object
function getRandomSubfield(obj) {
  //////////console.log(obj)
  const keys = Object.keys(obj);
  const validKeys = keys.filter(field => (field !== 'pos') && (field !== 'type'));
  const randomKey = validKeys[Math.floor(Math.random() * keys.length)];
  return randomKey;
}

// Helper function to find common word across multiple lists
function findCommonWordAcrossLists(lists) {
  const res = lists.reduce((a, b) => a.filter(c => b.includes(c))); // Get first common word or undefined
  return res;
}

function getRandomWordFromConjugations(conjugations, commonWordsList = []) {
  let fields = Object.keys(conjugations);
  const filteredFields = fields.filter(field => (field !== 'pos') && (field !== 'type') && (field !== 'group') && (field !== 'group'));
  const randomField = filteredFields[Math.floor(Math.random() * filteredFields.length)];
  const subfields = Object.keys(conjugations[randomField]);
  let randomSubfield = subfields[Math.floor(Math.random() * subfields.length)];
  const words = conjugations[randomField][randomSubfield];
  const randomWord = words[Math.floor(Math.random() * words.length)];
  //////////console.log(randomField+":"+randomSubfield+":"+randomWord)
  if (randomWord == undefined) {
    return getRandomWordFromConjugations(conjugations, commonWordsList);
  }
  const isInAllSubfields = commonWordsList.includes(randomWord)
  if (randomWord.length <= 1 || randomWord == null || isInAllSubfields) {
    //////////console.log(randomWord+" is not not a wrong answer")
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
  currentQuizBucket = 'inflection';

  utils.ClearPageForQuizContainer();
  utils.removeSnooze()

  const correctVocab = filteredVocabList[currentVocabIndex];
  if (!utils.checkEligible(correctVocab, utils.hasConjugations, false)) {
    currentVocabIndex--;
    return showNextItem();
  }
  let result = utils.prepareOptionsForQuiz6(correctVocab);
  currentQuizWord = correctVocab.word;
  currentQuizDefinition = result[1];
  conjToTest = result[2];
  correctConj = currentQuizDefinition
  quizType = result[4];

  wordToSpeak = currentQuizWord;

  utils.prepareQuiz6(result[0], result[1], result[5]);
  currentTest = { quizStyle: (quizType == "6") ? "Give inflection, ask type of inflection" : "Ask for word group", vocab: correctVocab.word, book: correctVocab.book };

}
function quizStyle7() {
  currentQuizBucket = 'inflection';
  utils.removeSnooze()
  shouldSpeak = false;

  utils.ClearPageForQuizContainer();
  const correctVocab = filteredVocabList[currentVocabIndex];

  if (!utils.checkEligible(correctVocab, utils.hasConjugations, false)) {
    currentVocabIndex--;
    return showNextItem();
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
  currentTest = { quizStyle: "Give type of inflection, ask inflection", vocab: correctVocab.word, book: correctVocab.book };

}
function quizStyle8() {
  currentQuizBucket = 'listeningMCQ';
  //////console.log("quiz style 8, listening quiz")
  utils.ClearPageForQuizContainer();
  utils.showNextAndAutoplay()

  document.getElementById('speakQuiz').style.display = "block"
  const eligibleVocab = utils.getEligibleVocabs(filteredVocabList);
  if (eligibleVocab.length < 1) {
    showNextVocab();
    return;
  }
  const correctVocab = utils.getTestWord(eligibleVocab);
  currentQuizWord = correctVocab.word;
  wordToSpeak = currentQuizWord;

  quizType = 'Listening';
  utils.setUp8Quiz(correctVocab, eligibleVocab, latinMedieval);
  currentTest = { quizStyle: "Pronounciation", vocab: correctVocab.word, book: correctVocab.book };

}
function quizStyle10() {
  currentQuizBucket = 'verbFormSpelling';
  currentSpellingReview = null;
  utils.ClearPageForQuizContainer();
  utils.removeSnooze();

  const correctVocab = filteredVocabList[currentVocabIndex];
  if (!utils.checkEligible(correctVocab, utils.hasVerbFormSpelling, false)) {
    currentVocabIndex--;
    return showNextItem();
  }

  const quizData = utils.prepareVerbFormSpellingQuiz(correctVocab);
  if (!quizData) {
    currentVocabIndex--;
    return showNextItem();
  }

  currentQuizWord = correctVocab.word;
  currentQuizDefinition = quizData.correctAnswer;
  currentSpellingReview = quizData.reviewText || null;
  quizType = quizData.quizType;
  wordToSpeak = currentQuizDefinition;
  console.log(correctVocab)
  utils.setupSpellingQuiz(correctVocab, {
    prompt: quizData.questionText,
    correctAnswer: currentQuizDefinition,
    hintText: quizData.hintText
  });
  currentTest = { quizStyle: quizData.testLabel, vocab: correctVocab.word, book: correctVocab.book };
}
function quizStyle11() {
  currentQuizBucket = 'germanPhraseSpelling';
  currentSpellingReview = null;
  utils.ClearPageForQuizContainer();
  utils.removeSnooze();

  const correctVocab = filteredVocabList[currentVocabIndex];
  const quizData = utils.prepareGermanPhraseSpellingQuiz(correctVocab);
  if (!quizData) {
    return quizStyle1();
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
  currentQuizBucket = 'reflexive';
  utils.ClearPageForQuizContainer();
  utils.removeSnooze();
  const correctVocab = filteredVocabList[currentVocabIndex];
  if (!utils.hasReflexive(correctVocab)) return showNextItem();

  const isReflexive = utils.isReflexive(correctVocab);
  currentQuizWord = correctVocab.word;
  currentQuizDefinition = isReflexive ? 'reflexive' : 'not reflexive';
  quizType = 'reflexive';
  isPairCorrect = isReflexive;
  utils.setupTFQuiz(correctVocab, currentQuizWord, currentQuizDefinition, `Is "${correctVocab.word}" reflexive?`);
  currentTest = { quizStyle: 'Ask if reflexive', vocab: correctVocab.word, book: correctVocab.book };
}
function quizStyle13() {
  currentQuizBucket = 'fixedConnectionSpelling';
  currentSpellingReview = null;
  utils.ClearPageForQuizContainer();
  utils.removeSnooze();
  const correctVocab = filteredVocabList[currentVocabIndex];
  const quizData = utils.prepareFixedConnectionSpellingQuiz(correctVocab);
  if (!quizData) return quizStyle1();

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
    speakWord: () => utils.speakWord(currentLanguage, wordToSpeak || currentQuizWord, latinMedieval),
    onCorrect: () => {
      recordAnswerResult('t');
      persistCurrentWordErrorState(true);
      showNextItem();
    },
    onIncorrect: () => {
      recordAnswerResult('f');
      persistCurrentWordErrorState(false);
      wrongVocabs.push(currentQuizWord);
    },
    reviewState: getAnswerReviewState(),
  });
}

function showCorrectAnswer(userAnswer = "", correctAnswer = "") {
  utils.renderCorrectAnswerReview({
    ...getAnswerReviewState(),
    userAnswer,
    correctAnswer,
  });
}
function checkTrueFalse(isTrue) {
  utils.handleTrueFalseAnswer({
    isTrue,
    isPairCorrect,
    onCorrect: () => {
      recordAnswerResult('t');
      persistCurrentWordErrorState(true);
      showNextItem();
    },
    onIncorrect: () => {
      recordAnswerResult('f');
      persistCurrentWordErrorState(false);
      wrongVocabs.push(currentQuizWord);
    },
    reviewState: getAnswerReviewState(),
  });
}
function checkSpelling() {
  const spellingContainer = document.getElementById('SpellingContainer');
  const answerInput = document.getElementById('answer');
  const rawCorrect = spellingContainer?.dataset.correctAnswer || currentQuizWord || "";
  const inputValue = answerInput?.value || "";

  utils.handleSpellingAnswer({
    currentLanguage,
    rawCorrect,
    inputValue,
    displayUserAnswer: inputValue,
    speakWord: () => utils.speakWord(currentLanguage, wordToSpeak || currentQuizWord, latinMedieval),
    onCorrect: () => {
      recordAnswerResult('t');
      persistCurrentWordErrorState(true);
      showNextItem();
    },
    onIncorrect: () => {
      recordAnswerResult('f');
      persistCurrentWordErrorState(false);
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
function shuffleArray(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
}
function recordAnswerResult(result) {
  currentTest.correct = result;
  totalCountYet += 1;
  if (result === 't') {
    currentQuizNo += 1;
    correctCount += 1;
  }
  recordHistory.push(currentTest);
  //////////console.log("currentTest",currentTest);
  //////////console.log("recordHistory",recordHistory);
  const correctRate = (correctCount / totalCountYet) * 100;
  document.getElementById('correctCountDiv').innerHTML = `<span style="color: green;">${currentQuizNo}</span> / ${totalCountYet}  CorrectRate: ${correctRate.toFixed(2)}%`;
}

function removeCurrentVocab() {
  if (currentVocabIndex !== null) {
    filteredVocabList.splice(currentVocabIndex, 1);

    chrome.storage.local.set({ filteredVocabList: vocabList }, function () {
      //////////console.log(`Removed "${currentQuizWord}" from the filtered vocab list.`);
    });
  }
}
function endTest() {
  redoUsesLastWrongQuizType = false;
  currentQuizNo = 0;
  totalNoCount = 0;
  document.getElementById("incorrectMessage").style.display = 'none';
  document.getElementById("end").style.display = 'none';
  document.getElementById("correctCountDiv").style.display = 'none';
  document.getElementById("donzo").style.display = 'none';
  document.getElementById("quizContainer").style.display = 'none';
  document.getElementById('trueFalseContainer').style.display = 'none';
  document.getElementById('correctDefinition').style.display = 'none';
  document.getElementById('SpellingContainer').style.display = 'none';
  nextButton.style.display = 'none';
  document.getElementById('nextAfterIncorrectButton').style.display = 'none';

  const showTestResult = document.getElementById('showTestResult');
  showTestResult.style.display = '';
  let quizStats = analyzeByQuizStyle(recordHistory);
  buildChartPerQuiz(quizStats);
  if (wrongVocabs.length >= 4) {
    document.getElementById("redo").style.display = '';
  } else {
    document.getElementById("redo").style.display = 'None';
  }
  chrome.storage.local.get('recordHistories', function (result) {
    let histories = result.recordHistories || [];
    // Get the current book (from your UI or state)
    buildChartPerQuiz(quizStats, histories, selectedTestBook);
    drawCorrectnessTrend(histories, recordHistory);
    histories.push(recordHistory);
    chrome.storage.local.set({ recordHistories: histories }, function () {
    });
  });
}
function analyzeByQuizStyle(data) {
  const stats = {};

  // First, count totals
  for (const item of data) {
    const style = item.quizStyle;
    const isCorrect = item.correct === "t";

    if (!stats[style]) {
      stats[style] = { correct: 0, incorrect: 0, total: 0 };
    }

    if (isCorrect) stats[style].correct++;
    else stats[style].incorrect++;
    stats[style].total++;
  }

  // Now, convert to percentages
  Object.keys(stats).forEach(style => {
    const s = stats[style];
    stats[style] = {
      correct: s.total ? (s.correct / s.total) * 100 : 0,
      incorrect: s.total ? (s.incorrect / s.total) * 100 : 0
    };
  });

  return stats;
}
function buildChartPerQuiz(quizStats, recordHistories = [], currentBook = "") {
  const styles = Object.keys(quizStats);
  const correctCounts = styles.map(style => quizStats[style].correct);

  // Calculate average correctness for each style from history
  let avgCorrectness = [];
  if (recordHistories.length && currentBook) {
    const avgByStyle = getAverageCorrectnessByStyle(recordHistories, currentBook);
    avgCorrectness = styles.map(style => avgByStyle[style] !== undefined ? avgByStyle[style] : 0);
  }

  const datasets = [
    {
      label: 'Current Correct (%)',
      data: correctCounts,
      barPercentage: 0.4,
      backgroundColor: '#9FC87E'
    }
  ];

  if (avgCorrectness.length) {
    datasets.push({
      label: 'History Avg Correct (%)',
      data: avgCorrectness,
      barPercentage: 0.4,
      backgroundColor: '#2196f3'
    });
  }

  // Destroy previous chart instance if it exists
  if (quizChartInstance) {
    quizChartInstance.destroy();
  }

  quizChartInstance = new Chart(document.getElementById("quizChart1"), {
    type: 'bar',
    data: {
      labels: styles,
      datasets: datasets
    },
    options: {
      responsive: false,
      plugins: {
        title: {
          display: true,
          text: 'Quiz Results by Style (Current & History Avg for this collection)'
        }
      },
      maintainAspectRatio: false,
      scales: {
        y: {
          min: 0,
          max: 100,
          title: { display: true, text: 'Correctness (%)' }
        }
      }
    }
  });
}
function getAverageCorrectnessByStyle(recordHistories, book) {
  const styleTotals = {};
  const styleCounts = {};

  recordHistories.forEach(history => {
    history.forEach(item => {
      if (book && item.book !== book) return;
      const style = item.quizStyle;
      if (!styleTotals[style]) {
        styleTotals[style] = 0;
        styleCounts[style] = 0;
      }
      if (item.correct === 't') styleTotals[style]++;
      styleCounts[style]++;
    });
  });

  const averages = {};
  Object.keys(styleTotals).forEach(style => {
    averages[style] = styleCounts[style] ? (styleTotals[style] / styleCounts[style]) * 100 : 0;
  });
  return averages;
}
function drawCorrectnessTrend(recordHistories, currentRecord) {
  // Only use the last 7 histories (so with currentRecord, you get 8 points)
  const recentHistories = recordHistories.slice(-7);

  // Calculate correctness for each history
  const correctnessList = recentHistories.map(history => {
    const total = history.length;
    const correct = history.filter(item => item.correct === 't').length;
    return total ? (correct / total) * 100 : 0;
  });

  // Calculate current test correctness
  const currentTotal = currentRecord.length;
  const currentCorrect = currentRecord.filter(item => item.correct === 't').length;
  const currentCorrectness = currentTotal ? (currentCorrect / currentTotal) * 100 : 0;

  // Calculate average of previous histories
  const prevAvg = correctnessList.length
    ? correctnessList.reduce((a, b) => a + b, 0) / correctnessList.length
    : 0;

  // Prepare data for chart
  const labels = correctnessList.map((_, i) => `Test ${recordHistories.length - correctnessList.length + i + 1}`);
  labels.push('Current Test');

  const data = [...correctnessList, currentCorrectness];

  // Draw chart
  const ctx = document.getElementById('trendChart').getContext('2d');
  if (window.trendChartInstance) window.trendChartInstance.destroy(); // Prevent overlap

  window.trendChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [{
        label: 'Correctness (%)',
        data: data,
        borderColor: '#4caf50',
        backgroundColor: 'rgba(76, 175, 80, 0.1)',
        fill: true,
        tension: 0.2,
        pointBackgroundColor: labels.map((l, i) =>
          i === data.length - 1
            ? (currentCorrectness >= prevAvg ? '#2196f3' : '#e91e63')
            : '#4caf50'
        ),
        pointRadius: labels.map((l, i) => i === data.length - 1 ? 7 : 4)
      }]
    },
    options: {
      responsive: false,
      plugins: {
        title: {
          display: true,
          text: `Correctness Trend (Current: ${currentCorrectness.toFixed(2)}%, History Avg: ${prevAvg.toFixed(2)}%)`
        },
        legend: { display: false }
      },
      scales: {
        y: {
          min: 0,
          max: 100,
          title: { display: true, text: 'Correctness (%)' }
        }
      }
    }
  });
}
