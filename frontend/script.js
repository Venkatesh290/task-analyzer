const API_BASE_URL = 'http://127.0.0.1:8000/api';

let tasks = [];
let currentStrategy = 'smart_balance';

const strategyDescriptions = {
    smart_balance: 'Balances urgency, importance, effort, and dependencies for optimal task selection',
    fastest_wins: 'Prioritizes quick, low-effort tasks to build momentum',
    high_impact: 'Focuses on high-importance tasks regardless of urgency or effort',
    deadline_driven: 'Prioritizes based primarily on due dates and urgency'
};

const elements = {
    taskForm: document.getElementById('taskForm'),
    bulkInput: document.getElementById('bulkInput'),
    importBulkBtn: document.getElementById('importBulk'),
    analyzeBtn: document.getElementById('analyzeBtn'),
    suggestBtn: document.getElementById('suggestBtn'),
    clearBtn: document.getElementById('clearBtn'),
    tasksList: document.getElementById('tasksList'),
    taskCount: document.getElementById('taskCount'),
    strategy: document.getElementById('strategy'),
    strategyInfo: document.getElementById('strategyInfo'),
    loadingState: document.getElementById('loadingState'),
    errorState: document.getElementById('errorState'),
    resultsContainer: document.getElementById('resultsContainer'),
    emptyState: document.getElementById('emptyState'),
    tasksDisplay: document.getElementById('tasksDisplay'),
    warningsContainer: document.getElementById('warningsContainer'),
    warningsList: document.getElementById('warningsList'),
    summaryStats: document.getElementById('summaryStats')
};

document.addEventListener('DOMContentLoaded', () => {
    initializeEventListeners();
    updateStrategyInfo();
    updateTasksList();
});

function initializeEventListeners() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    elements.taskForm.addEventListener('submit', handleTaskFormSubmit);
    elements.importBulkBtn.addEventListener('click', handleBulkImport);
    elements.analyzeBtn.addEventListener('click', () => analyzeTasks(false));
    elements.suggestBtn.addEventListener('click', () => analyzeTasks(true));
    elements.clearBtn.addEventListener('click', handleClearAll);

    elements.strategy.addEventListener('change', (e) => {
        currentStrategy = e.target.value;
        updateStrategyInfo();
    });
}

function switchTab(tab) {
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.toggle('active', content.id === `${tab}Tab`);
    });
}

function updateStrategyInfo() {
    elements.strategyInfo.textContent = strategyDescriptions[currentStrategy];
}

function handleTaskFormSubmit(e) {
    e.preventDefault();
    
    const task = {
        id: tasks.length + 1,
        title: document.getElementById('taskTitle').value.trim(),
        due_date: document.getElementById('dueDate').value,
        estimated_hours: parseFloat(document.getElementById('estimatedHours').value),
        importance: parseInt(document.getElementById('importance').value),
        dependencies: parseDependencies(document.getElementById('dependencies').value)
    };

    if (!validateTask(task)) {
        return;
    }

    tasks.push(task);
    elements.taskForm.reset();
    updateTasksList();
    showNotification('Task added successfully!', 'success');
}

function parseDependencies(input) {
    if (!input.trim()) return [];
    return input.split(',').map(id => parseInt(id.trim())).filter(id => !isNaN(id));
}

function validateTask(task) {
    if (!task.title) {
        showNotification('Task title is required', 'error');
        return false;
    }
    
    if (!task.due_date) {
        showNotification('Due date is required', 'error');
        return false;
    }
    
    if (task.estimated_hours <= 0) {
        showNotification('Estimated hours must be greater than 0', 'error');
        return false;
    }
    
    if (task.importance < 1 || task.importance > 10) {
        showNotification('Importance must be between 1 and 10', 'error');
        return false;
    }
    
    return true;
}

function handleBulkImport() {
    try {
        const bulkData = JSON.parse(elements.bulkInput.value);
        
        if (!Array.isArray(bulkData)) {
            showNotification('Input must be a JSON array', 'error');
            return;
        }

        let importedCount = 0;
        bulkData.forEach((task, index) => {
            if (!task.id) {
                task.id = tasks.length + importedCount + 1;
            }
            if (!task.dependencies) {
                task.dependencies = [];
            }
            
            if (validateTask(task)) {
                tasks.push(task);
                importedCount++;
            }
        });

        elements.bulkInput.value = '';
        updateTasksList();
        showNotification(`${importedCount} task(s) imported successfully!`, 'success');
        switchTab('form');
        
    } catch (error) {
        showNotification('Invalid JSON format', 'error');
    }
}

function updateTasksList() {
    elements.taskCount.textContent = tasks.length;
    
    if (tasks.length === 0) {
        elements.tasksList.innerHTML = '<p style="color: #6B7280; text-align: center; padding: 20px;">No tasks added yet</p>';
        elements.analyzeBtn.disabled = true;
        elements.suggestBtn.disabled = true;
        return;
    }

    elements.analyzeBtn.disabled = false;
    elements.suggestBtn.disabled = false;

    elements.tasksList.innerHTML = tasks.map((task, index) => `
        <div class="task-item">
            <div class="task-item-content">
                <div class="task-item-title">${task.title}</div>
                <div class="task-item-details">
                    Due: ${task.due_date} | ${task.estimated_hours}h | Importance: ${task.importance}/10
                    ${task.dependencies.length > 0 ? ` | Depends on: ${task.dependencies.join(', ')}` : ''}
                </div>
            </div>
            <button class="task-item-remove" onclick="removeTask(${index})">Remove</button>
        </div>
    `).join('');
}

function removeTask(index) {
    tasks.splice(index, 1);
    tasks.forEach((task, i) => {
        task.id = i + 1;
    });
    updateTasksList();
    showNotification('Task removed', 'info');
}

function handleClearAll() {
    if (tasks.length === 0) {
        showNotification('No tasks to clear', 'info');
        return;
    }
    
    if (confirm('Are you sure you want to clear all tasks?')) {
        tasks = [];
        updateTasksList();
        hideResults();
        showNotification('All tasks cleared', 'info');
    }
}

async function analyzeTasks(getSuggestions = false) {
    if (tasks.length === 0) {
        showNotification('No tasks to analyze', 'error');
        return;
    }

    showLoading();

    try {
        const endpoint = getSuggestions ? '/tasks/suggest/' : '/tasks/analyze/';
        const response = await fetch(`${API_BASE_URL}${endpoint}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                tasks: tasks,
                strategy: currentStrategy
            })
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        
        if (getSuggestions) {
            displaySuggestions(data);
        } else {
            displayResults(data);
        }

    } catch (error) {
        showError(`Error: ${error.message}. Make sure the Django server is running on port 8000.`);
    }
}

function displayResults(data) {
    hideLoading();
    elements.emptyState.style.display = 'none';
    elements.resultsContainer.style.display = 'block';

    if (data.warnings && data.warnings.length > 0) {
        elements.warningsContainer.style.display = 'block';
        elements.warningsList.innerHTML = data.warnings
            .map(warning => `<li>${warning}</li>`)
            .join('');
    } else {
        elements.warningsContainer.style.display = 'none';
    }

    const sortedTasks = data.sorted_tasks;
    const avgScore = sortedTasks.reduce((sum, task) => sum + task.priority_score, 0) / sortedTasks.length;
    const highPriority = sortedTasks.filter(t => t.priority_score >= 70).length;
    
    elements.summaryStats.innerHTML = `
        <div class="stat-card">
            <div class="stat-value">${sortedTasks.length}</div>
            <div class="stat-label">Total Tasks</div>
        </div>
        <div class="stat-card">
            <div class="stat-value">${highPriority}</div>
            <div class="stat-label">High Priority</div>
        </div>
        <div class="stat-card">
            <div class="stat-value">${avgScore.toFixed(1)}</div>
            <div class="stat-label">Avg Score</div>
        </div>
    `;

    elements.tasksDisplay.innerHTML = sortedTasks
        .map((task, index) => renderTaskCard(task, index + 1))
        .join('');
}

function displaySuggestions(data) {
    hideLoading();
    elements.emptyState.style.display = 'none';
    elements.resultsContainer.style.display = 'block';
    elements.warningsContainer.style.display = 'none';

    elements.summaryStats.innerHTML = `
        <div class="stat-card">
            <div class="stat-value">${data.suggestions.length}</div>
            <div class="stat-label">Top Suggestions</div>
        </div>
        <div class="stat-card">
            <div class="stat-value">${data.total_tasks_analyzed}</div>
            <div class="stat-label">Tasks Analyzed</div>
        </div>
        <div class="stat-card">
            <div class="stat-value">${data.date}</div>
            <div class="stat-label">Date</div>
        </div>
    `;

    elements.tasksDisplay.innerHTML = `
        <div style="background: linear-gradient(135deg, #DBEAFE 0%, #E0E7FF 100%); padding: 20px; border-radius: 12px; margin-bottom: 25px;">
            <h3 style="margin-bottom: 15px; color: #1E40AF;">💡 Top 3 Tasks for Today</h3>
            <p style="color: #1E3A8A;">Based on ${data.strategy_used.replace('_', ' ')} strategy</p>
        </div>
        ${data.suggestions.map(suggestion => renderSuggestionCard(suggestion)).join('')}
    `;
}

function renderTaskCard(task, rank) {
    const priorityLevel = getPriorityLevel(task.priority_score);
    const breakdown = task.score_breakdown;

    return `
        <div class="task-card">
            <div class="task-header">
                <div class="task-title">#${rank} ${task.title}</div>
                <div class="priority-badge priority-${priorityLevel.toLowerCase()}">
                    ${priorityLevel} (${task.priority_score.toFixed(1)})
                </div>
            </div>

            <div class="task-details">
                <div class="task-detail">
                    <span class="detail-label">Due Date</span>
                    <span class="detail-value">${task.due_date}</span>
                </div>
                <div class="task-detail">
                    <span class="detail-label">Estimated Hours</span>
                    <span class="detail-value">${task.estimated_hours}h</span>
                </div>
                <div class="task-detail">
                    <span class="detail-label">Importance</span>
                    <span class="detail-value">${task.importance}/10</span>
                </div>
                <div class="task-detail">
                    <span class="detail-label">Dependencies</span>
                    <span class="detail-value">${task.dependencies.length > 0 ? task.dependencies.join(', ') : 'None'}</span>
                </div>
            </div>

            <div class="score-breakdown">
                <h4>📊 Score Breakdown</h4>
                ${renderScoreItem('Urgency', breakdown.urgency)}
                ${renderScoreItem('Importance', breakdown.importance)}
                ${renderScoreItem('Effort', breakdown.effort)}
                ${renderScoreItem('Dependencies', breakdown.dependency)}
            </div>
        </div>
    `;
}

function renderSuggestionCard(suggestion) {
    const task = suggestion.task;
    const priorityLevel = suggestion.priority_level;

    return `
        <div class="task-card">
            <div class="task-header">
                <div class="task-title">🎯 ${suggestion.rank}. ${task.title}</div>
                <div class="priority-badge priority-${priorityLevel.toLowerCase()}">
                    ${priorityLevel} (${suggestion.priority_score.toFixed(1)})
                </div>
            </div>

            <div class="recommendation-box">
                <strong>Why this task?</strong><br>
                ${suggestion.recommendation}
            </div>

            <div class="task-details">
                <div class="task-detail">
                    <span class="detail-label">Due Date</span>
                    <span class="detail-value">${task.due_date}</span>
                </div>
                <div class="task-detail">
                    <span class="detail-label">Estimated Hours</span>
                    <span class="detail-value">${task.estimated_hours}h</span>
                </div>
                <div class="task-detail">
                    <span class="detail-label">Importance</span>
                    <span class="detail-value">${task.importance}/10</span>
                </div>
            </div>

            <div class="score-breakdown">
                <h4>📊 Detailed Breakdown</h4>
                ${renderScoreItem('Urgency', suggestion.score_breakdown.urgency)}
                ${renderScoreItem('Importance', suggestion.score_breakdown.importance)}
                ${renderScoreItem('Effort', suggestion.score_breakdown.effort)}
                ${renderScoreItem('Dependencies', suggestion.score_breakdown.dependency)}
            </div>
        </div>
    `;
}

function renderScoreItem(label, scoreData) {
    return `
        <div class="score-item">
            <strong>${label}</strong>
            <div class="score-bar-container">
                <div class="score-bar" style="width: ${scoreData.score}%"></div>
            </div>
            <span class="score-value">${scoreData.score.toFixed(0)}</span>
        </div>
        <div class="score-explanation">${scoreData.explanation}</div>
    `;
}

function getPriorityLevel(score) {
    if (score >= 80) return 'CRITICAL';
    if (score >= 60) return 'HIGH';
    if (score >= 40) return 'MEDIUM';
    return 'LOW';
}

function showLoading() {
    elements.loadingState.style.display = 'block';
    elements.errorState.style.display = 'none';
    elements.resultsContainer.style.display = 'none';
    elements.emptyState.style.display = 'none';
}

function hideLoading() {
    elements.loadingState.style.display = 'none';
}

function showError(message) {
    hideLoading();
    elements.errorState.style.display = 'block';
    elements.errorState.querySelector('.error-message').textContent = message;
    elements.resultsContainer.style.display = 'none';
    elements.emptyState.style.display = 'none';
}

function hideResults() {
    elements.resultsContainer.style.display = 'none';
    elements.emptyState.style.display = 'block';
}

function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.textContent = message;
    
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 15px 25px;
        background: ${type === 'success' ? '#10B981' : type === 'error' ? '#EF4444' : '#3B82F6'};
        color: white;
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
        z-index: 1000;
        animation: slideIn 0.3s ease;
    `;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.style.animation = 'slideOut 0.3s ease';
        setTimeout(() => notification.remove(), 300);
    }, 3000);
}

const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn {
        from {
            transform: translateX(400px);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }
    
    @keyframes slideOut {
        from {
            transform: translateX(0);
            opacity: 1;
        }
        to {
            transform: translateX(400px);
            opacity: 0;
        }
    }
`;
document.head.appendChild(style);