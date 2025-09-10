class WordleBot {
    constructor() {
        this.currentMode = 'daily';
        this.currentRow = 0;
        this.gameBoard = document.querySelector('.game-board');
        this.message = document.getElementById('message');
        this.customInput = document.getElementById('custom-input');
        this.resetBtn = document.getElementById('reset-btn');
        this.startBotBtn = document.getElementById('start-bot');
        this.apiBaseUrl = 'https://wordle.votee.dev:8000';
        this.wordList = WORDS.filter(word => word.length === 5).map(word => word.toUpperCase());
        this.remainingWords = [...this.wordList];

        this.initializeBoard();
        this.setupEventListeners();
    }

    initializeBoard() {
        this.gameBoard.innerHTML = '';
        for (let i = 0; i < 6; i++) {
            const row = document.createElement('div');
            row.className = 'row';
            for (let j = 0; j < 5; j++) {
                const cell = document.createElement('div');
                cell.className = 'cell';
                row.appendChild(cell);
            }
            this.gameBoard.appendChild(row);
        }
        this.currentRow = 0;
    }

    setupEventListeners() {
        // Tab navigation
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                // Update tab buttons
                document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                
                // Update tab panes
                document.querySelectorAll('.tab-pane').forEach(pane => pane.classList.remove('active'));
                document.getElementById(`${btn.dataset.tab}-tab`).classList.add('active');
                
                // Update current mode
                this.currentMode = btn.dataset.tab;
                this.resetGame();
            });
        });

        // Reset button
        this.resetBtn.addEventListener('click', () => this.resetGame());

        // Start bot button
        this.startBotBtn.addEventListener('click', () => this.startBotAnalysis());

        // Custom word submission
        document.getElementById('custom-submit')?.addEventListener('click', () => {
            const word = document.getElementById('custom-word').value.toLowerCase();
            if (this.validateWord(word)) {
                this.resetGame();
            }
        });
    }

    validateWord(word) {
        if (word.length !== 5) {
            this.showMessage('Please enter a 5-letter word');
            return false;
        }
        if (!/^[A-Z]+$/.test(word)) {
            this.showMessage('Word must contain only letters');
            return false;
        }
        return true;
    }

    resetGame() {
        this.initializeBoard();
        this.showMessage('');
        this.startBotBtn.disabled = false;
    }

    showMessage(text) {
        this.message.textContent = text;
    }

    async makeGuess(guess) {
        try {
            let url;
            // Convert guess to lowercase for API call
            const params = new URLSearchParams({ guess: guess.toLowerCase() });

            switch (this.currentMode) {
                case 'daily':
                    url = `${this.apiBaseUrl}/daily?${params}`;
                    break;
                case 'random':
                    const seedInput = document.getElementById('seed-input');
                    if (seedInput.value) {
                        const seed = parseInt(seedInput.value);
                        if (seed <= 0) {
                            this.showMessage('Seed must be greater than 0');
                            return null;
                        }
                        params.append('seed', seed);
                    }
                    url = `${this.apiBaseUrl}/random?${params}`;
                    break;
                case 'custom':
                    const customWord = document.getElementById('custom-word').value.toUpperCase();
                    url = `${this.apiBaseUrl}/word/${customWord.toLowerCase()}?${params}`;
                    break;
            }

            const response = await fetch(url);
            const results = await response.json();
            return results;
        } catch (error) {
            this.showMessage('Error making guess. Please try again.');
            return null;
        }
    }

    updateBoard(results) {
        const row = this.gameBoard.children[this.currentRow];
        results.forEach((result, index) => {
            const cell = row.children[index];
            cell.textContent = result.guess;
            cell.classList.add(result.result);
        });
        this.currentRow++;
    }

    isGameComplete(results) {
        return results.every(result => result.result === 'correct') || this.currentRow >= 6;
    }

    async startBotAnalysis() {
        // Validate custom word if in custom mode
        if (this.currentMode === 'custom') {
            const customWord = document.getElementById('custom-word').value.toUpperCase();
            if (!this.validateWord(customWord)) {
                return;
            }
        }

        this.startBotBtn.disabled = true;
        // Reset the game state
        this.remainingWords = [...this.wordList];
        console.log('Initial word list size:', this.remainingWords.length);
        
        // Step 1: Start with a random word from initial guesses
        let currentGuess = this.getInitialGuess();
        let guessCount = 0;
        const maxGuesses = 6;

        try {
            while (guessCount < maxGuesses) {
                // Make the guess and get results
                const results = await this.makeGuess(currentGuess);
                if (!results) {
                    this.startBotBtn.disabled = false;
                    return;
                }

                // Update the game board with the results
                this.updateBoard(results);
                guessCount++;

                // Check if we've won
                if (results.every(r => r.result === 'correct')) {
                    const message = `Success! Found the word "${currentGuess}" in ${guessCount} ${guessCount === 1 ? 'try' : 'tries'}! 🎉`;
                    this.showMessage(message);
                    break;
                }

                // Check if we've run out of guesses
                if (guessCount >= maxGuesses) {
                    this.showMessage('Game over! Maximum attempts reached. 😢');
                    break;
                }

                // Calculate the next best guess using entropy
                currentGuess = this.calculateNextGuess(results);
                if (!currentGuess) {
                    this.showMessage('No valid words remaining! Something went wrong. 🤔');
                    break;
                }

                // Add a delay between guesses for better visualization
                await new Promise(resolve => setTimeout(resolve, 1000));
            }
        } catch (error) {
            console.error('Error during bot analysis:', error);
            this.showMessage('An error occurred while making guesses. Please try again.');
        } finally {
            this.startBotBtn.disabled = false;
        }
    }

    getInitialGuess() {
        // These words have high entropy and are good starting guesses
        const initialGuesses = ['STARE', 'CRANE', 'TRACE', 'SLATE', 'RAISE'];
        return initialGuesses[Math.floor(Math.random() * initialGuesses.length)];
    }

    calculateFrequencies(words) {
        const letterFreq = Array(26).fill(0);
        const positionFreq = Array(5).fill().map(() => Array(26).fill(0));
        
        words.forEach(word => {
            for (let i = 0; i < word.length; i++) {
                const charCode = word.charCodeAt(i) - 65; // 'A' = 65
                letterFreq[charCode]++;
                positionFreq[i][charCode]++;
            }
        });
        
        return { letterFreq, positionFreq };
    }

    calculateWordScore(word, letterFreq, positionFreq) {
        let score = 0;
        const usedLetters = new Set();
        
        for (let i = 0; i < word.length; i++) {
            const charCode = word.charCodeAt(i) - 65;
            
            // Add position-specific frequency
            score += positionFreq[i][charCode];
            
            // Add overall letter frequency if we haven't counted this letter yet
            if (!usedLetters.has(word[i])) {
                score += letterFreq[charCode];
                usedLetters.add(word[i]);
            }
        }
        
        return score;
    }

    calculateNextGuess(previousResults) {
        // For first guess, return a random initial guess
        if (!previousResults) {
            return this.getInitialGuess();
        }

        // Add debug logging for the feedback
        console.log('Feedback from previous guess:', previousResults);

        // Filter remaining words based on previous results
        const beforeCount = this.remainingWords.length;
        this.remainingWords = this.remainingWords.filter(word => {
            const isValid = this.isWordValid(word, previousResults);
            if (isValid) {
                console.log('Valid word found:', word);
            }
            return isValid;
        });

        console.log(`Filtered words from ${beforeCount} to ${this.remainingWords.length}`);
        if (this.remainingWords.length < 10) {
            console.log('Remaining words:', this.remainingWords);
        }

        // If no words remain, something went wrong with the filtering
        if (this.remainingWords.length === 0) {
            console.error('No valid words remaining after filtering');
            return null;
        }

        // If we have very few words left, just pick the first one
        if (this.remainingWords.length <= 2) {
            return this.remainingWords[0];
        }

        // Calculate letter frequencies for remaining words
        const { letterFreq, positionFreq } = this.calculateFrequencies(this.remainingWords);

        // Calculate entropy scores for each remaining word
        const wordScores = this.remainingWords.map(word => ({
            word,
            score: this.calculateWordScore(word, letterFreq, positionFreq)
        }));

        // Sort by score and return the highest scoring word
        wordScores.sort((a, b) => b.score - a.score);
        return wordScores[0].word;
    }

    isWordValid(word, previousResults) {
        // Check each position based on previous results
        for (let i = 0; i < previousResults.length; i++) {
            const { guess: letter, result } = previousResults[i];
            const upperLetter = letter.toUpperCase();
            
            switch (result) {
                case 'correct':
                    // Must have the exact letter in the exact position
                    if (word[i] !== upperLetter) {
                        return false;
                    }
                    break;
                    
                case 'present':
                    // Letter must exist somewhere in the word (frequency doesn't matter)
                    if (!word.includes(upperLetter)) {
                        return false;
                    }
                    break;
                    
                case 'absent':
                    // Letter must not exist in word at all
                    if (word.includes(upperLetter)) {
                        return false;
                    }
                    break;
            }
        }

        return true;
    }
}

// Initialize the game when the page loads
document.addEventListener('DOMContentLoaded', () => {
    new WordleBot();
});
