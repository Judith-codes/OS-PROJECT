// Memory structure to keep track of blocks
let memoryState = []; // Current state
let isInitialized = false;

// DOM Elements
const blockSizesInput = document.getElementById('block-sizes');
const partitionTypeSelect = document.getElementById('partition-type');
const processIdInput = document.getElementById('process-id');
const processSizeInput = document.getElementById('process-size');
const allocateBtn = document.getElementById('btn-allocate');
const nextBtn = document.getElementById('btn-next');
const resetBtn = document.getElementById('btn-reset');
const statusMessage = document.getElementById('status-message');
const visualizationContainer = document.getElementById('visualization');
const memoryBlocksContainer = document.getElementById('memory-blocks');
const fragStats = document.getElementById('fragmentation-stats');
const totalFragSpan = document.getElementById('total-frag');

// Event Listeners
allocateBtn.addEventListener('click', handleAllocation);
nextBtn.addEventListener('click', handleNextRequest);
resetBtn.addEventListener('click', handleReset);
blockSizesInput.addEventListener('input', () => { isInitialized = false; });
partitionTypeSelect.addEventListener('change', () => { 
    if(isInitialized) handleReset(); 
});

function initMemory() {
    const sizesStr = blockSizesInput.value.trim();
    if (!sizesStr) {
        showStatus('Please enter memory block sizes.', 'error');
        return false;
    }

    const sizes = sizesStr.split(',').map(s => parseInt(s.trim())).filter(s => !isNaN(s) && s > 0);
    
    if (sizes.length < 4) {
        showStatus('Please enter at least 4 valid memory block sizes separated by comma.', 'error');
        return false;
    }
    
    // Initialize memory state
    memoryState = sizes.map((size, index) => ({
        id: index,
        totalSize: size,
        segments: [{
            type: 'free',
            size: size,
            processId: null
        }]
    }));

    isInitialized = true;
    visualizationContainer.style.display = 'block';
    updateVisualization();
    return true;
}

function showStatus(message, type) {
    statusMessage.textContent = message;
    statusMessage.className = `status-message ${type}`;
    // Clear success message after some time to keep UI clean
    if (type === 'success') {
        setTimeout(() => {
            if(statusMessage.className.includes('success')) {
                statusMessage.className = 'status-message hidden';
            }
        }, 4000);
    }
}

function handleAllocation() {
    statusMessage.className = 'status-message hidden'; // reset alert

    if (!isInitialized) {
        if (!initMemory()) return;
    }

    const pId = processIdInput.value.trim();
    const pSize = parseInt(processSizeInput.value.trim());

    if (!pId || isNaN(pSize) || pSize <= 0) {
        showStatus('Please enter a valid Process ID and Size > 0.', 'error');
        return;
    }

    // Check if process ID already exists
    const exists = memoryState.some(block => 
        block.segments.some(seg => seg.processId === pId)
    );
    if (exists) {
        showStatus('Process ID already exists. Use a unique ID.', 'error');
        return;
    }

    const partitionType = partitionTypeSelect.value;
    
    // -------------------------------------------------------------
    // BEST FIT ALGORITHM LOGIC
    // -------------------------------------------------------------
    let bestBlockIdx = -1;
    let bestSegmentIdx = -1;
    let minDiff = Infinity;

    // Scan memory blocks to find the smallest suitable free segment
    for (let i = 0; i < memoryState.length; i++) {
        const block = memoryState[i];
        for (let j = 0; j < block.segments.length; j++) {
            const seg = block.segments[j];
            if (seg.type === 'free' && seg.size >= pSize) {
                const diff = seg.size - pSize;
                // Best Fit prefers the smallest positive difference
                if (diff < minDiff) {
                    minDiff = diff;
                    bestBlockIdx = i;
                    bestSegmentIdx = j;
                }
            }
        }
    }

    // If no suitable block was found
    if (bestBlockIdx === -1) {
        showStatus('Allocation failed: Not enough memory for Best Fit.', 'error');
        return;
    }

    // Allocate memory in the chosen block/segment
    const targetBlock = memoryState[bestBlockIdx];
    const targetSeg = targetBlock.segments[bestSegmentIdx];

    if (partitionType === 'fixed') {
        // FIXED PARTITIONING
        // Entire block becomes split into allocated & internal fragmentation
        const fragSize = targetSeg.size - pSize;
        
        targetBlock.segments.splice(bestSegmentIdx, 1, 
            { type: 'allocated', size: pSize, processId: pId },
            { type: 'frag', size: fragSize, processId: null }
        );
        
    } else {
        // VARIABLE PARTITIONING
        // Block is split into allocated & remaining free space
        const freeSize = targetSeg.size - pSize;
        
        const newSegments = [{ type: 'allocated', size: pSize, processId: pId }];
        if (freeSize > 0) {
            newSegments.push({ type: 'free', size: freeSize, processId: null });
        }
        
        targetBlock.segments.splice(bestSegmentIdx, 1, ...newSegments);
    }

    updateVisualization();
    showStatus(`Process ${pId} allocated successfully.`, 'success');
}

function updateVisualization() {
    memoryBlocksContainer.innerHTML = '';
    const partitionType = partitionTypeSelect.value;
    
    let externalFrag = 0;
    let internalFrag = 0;

    memoryState.forEach((block, index) => {
        // Wrapper for responsive styling
        const wrapperEl = document.createElement('div');
        
        // Add info label outside the block for neatness
        const infoEl = document.createElement('div');
        infoEl.className = 'block-info';
        infoEl.textContent = `Block ${index + 1} (${block.totalSize})`;
        wrapperEl.appendChild(infoEl);
        
        // Create block visual container
        const blockEl = document.createElement('div');
        blockEl.className = 'memory-block';

        let currentTotalSize = block.totalSize;

        block.segments.forEach(seg => {
            if (seg.size === 0) return;

            const segEl = document.createElement('div');
            segEl.className = `block-segment segment-${seg.type}`;
            
            // Width is proportional to original block size
            const widthPct = (seg.size / currentTotalSize) * 100;
            segEl.style.width = `${widthPct}%`;

            if (seg.type === 'allocated') {
                segEl.textContent = `${seg.processId} (${seg.size})`;
            } else if (seg.type === 'frag') {
                segEl.textContent = `Int. Frag (${seg.size})`;
                internalFrag += seg.size;
            } else if (seg.type === 'free') {
                segEl.textContent = `Free (${seg.size})`;
                if (partitionType === 'variable') {
                    externalFrag += seg.size;
                }
            }
            
            // Show tooltips easily using HTML title
            segEl.title = segEl.textContent;
            
            blockEl.appendChild(segEl);
        });

        wrapperEl.appendChild(blockEl);
        memoryBlocksContainer.appendChild(wrapperEl);
    });

    // Update fragmentation statistics
    fragStats.classList.remove('hidden');
    if (partitionType === 'fixed') {
        totalFragSpan.innerHTML = `<strong>${internalFrag}</strong> (Internal Fragmentation)`;
    } else {
        totalFragSpan.innerHTML = `<strong>${externalFrag}</strong> (Available Free Space / External Fragmentation)`;
    }
}

function handleNextRequest() {
    processIdInput.value = '';
    processSizeInput.value = '';
    statusMessage.className = 'status-message hidden';
    processIdInput.focus();
}

function handleReset() {
    isInitialized = false;
    memoryState = [];
    
    processIdInput.value = '';
    processSizeInput.value = '';
    blockSizesInput.value = '';
    
    statusMessage.className = 'status-message hidden';
    visualizationContainer.style.display = 'none';
    memoryBlocksContainer.innerHTML = '';
    fragStats.classList.add('hidden');
}
