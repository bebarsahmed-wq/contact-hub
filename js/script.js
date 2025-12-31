// Array to store contacts
let contacts = JSON.parse(localStorage.getItem('contacts')) || [];
let editMode = false;
let currentContactId = null;
let searchTimeout = null;
let currentPhotoBase64 = null; // Temp store for photo during edit/add

// Init
document.addEventListener('DOMContentLoaded', displayContacts);

//  HELPER FUNCTIONS // 

function saveToLocal() {
    localStorage.setItem('contacts', JSON.stringify(contacts));
}

function escapeHtml(text) {
    if (!text) return '';
    return text.toString()
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

// Generate Avatar Initials
function getInitials(name) {
    const parts = name.trim().split(' ');
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
}

// Handle Photo Selection
function handlePhotoSelect(input) {
    if (input.files && input.files[0]) {
        const reader = new FileReader();
        reader.onload = function(e) {
            currentPhotoBase64 = e.target.result;
            // Update Preview
            const preview = document.getElementById('photoPreview');
            preview.innerHTML = `<img src="${currentPhotoBase64}" alt="Preview">`;
        }
        reader.readAsDataURL(input.files[0]);
    }
}

// CORE LOGIC //

function saveContact() {
    const name = document.getElementById('name').value.trim();
    const phone = document.getElementById('phone').value.trim();
    const email = document.getElementById('email').value.trim();
    const address = document.getElementById('address').value.trim();
    const group = document.getElementById('group').value; 
    const notes = document.getElementById('notes').value.trim();
    const isFav = document.getElementById('isFav').checked;
    const isEmergency = document.getElementById('isEmergency').checked;

    let hasError = false;

    // 1. Name Validation
    if (!name) {
        showNameError('Name is required');
        hasError = true;
    } else if (/[^a-zA-Z\u0600-\u06FF\s]/.test(name)) {
        showNameError('Name should contain only letters');
        hasError = true;
    } else if (name.length < 3) {
        showNameError('Name is too short (min 3 chars)');
        hasError = true;
    } else if (/(.)\1{3,}/.test(name)) {
        showNameError('Name contains repetitive characters');
        hasError = true;
    } else {
        // Name Duplication Check
        const nameExists = contacts.some(c => c.name.toLowerCase() === name.toLowerCase() && c.id !== currentContactId);
        if (nameExists) {
            showNameError('Name already exists');
            hasError = true;
        } else {
            clearNameError();
        }
    }

    // 2. Phone Validation (Required + Regex + Duplication)
    const egyPhoneRegex = /^01[0125][0-9]{8}$/;
    if (!phone) {
        showPhoneError('Phone number is required');
        hasError = true;
    } else if (!egyPhoneRegex.test(phone)) {
        showPhoneError('Please enter a valid Egyptian phone number');
        hasError = true;
    } else {
        // Phone Duplication Check
        const phoneExists = contacts.some(c => c.phone === phone && c.id !== currentContactId);
        if (phoneExists) {
            showPhoneError('Phone number already exists');
            hasError = true;
        } else {
            clearPhoneError();
        }
    }

    // 3. Email Validation (Format + Duplication)
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (email && !emailRegex.test(email)) {
        showEmailError('Please enter a valid email');
        hasError = true;
    } else if (email) {
         // Email Duplication Check
         const emailExists = contacts.some(c => c.email.toLowerCase() === email.toLowerCase() && c.id !== currentContactId);
         if (emailExists) {
             showEmailError('Email already exists');
             hasError = true;
         } else {
             clearEmailError();
         }
    } else {
        clearEmailError();
    }

    if (hasError) return;

    // Basic Validation Removed (Refactored above)


    const contactData = {
        name, phone, email, address, group, notes, isFav, isEmergency,
        photo: currentPhotoBase64 // Save the photo
    };

    if (editMode) {
        // Edit Existing
        const index = contacts.findIndex(c => c.id === currentContactId);
        if (index > -1) {
            contacts[index] = { id: currentContactId, ...contactData };
            Swal.fire({
                icon: 'success',
                title: 'Updated',
                text: 'Contact details updated.',
                timer: 1500, showConfirmButton: false
            });
        }
    } else {
        // Add New
        const newContact = {
            id: Date.now(),
            ...contactData
        };
        contacts.push(newContact);
        Swal.fire({
            icon: 'success',
            title: 'Added!',
            text: 'Contact has been added successfully.',
            confirmButtonColor: '#16a34a',
            confirmButtonText: 'OK'
        });
    }

    saveToLocal();
    displayContacts();
    closeModal();
}

function displayContacts() {
    // DOM Elements
    const mainContainer = document.getElementById('contactsContainer');
    const favContainer = document.getElementById('favWidgetContainer');
    const emergencyContainer = document.getElementById('emergencyWidgetContainer');
    
    // Clear All
    mainContainer.innerHTML = '';
    favContainer.innerHTML = '';
    emergencyContainer.innerHTML = '';

    // Search Filter
    const searchVal = document.getElementById('searchInput').value.toLowerCase();
    const filtered = contacts.filter(c => 
        c.name.toLowerCase().includes(searchVal) || 
        c.phone.includes(searchVal) ||
        (c.group && c.group.toLowerCase().includes(searchVal))
    );

    // --- 1. RENDER MAIN GRID ---
    if (filtered.length === 0) {
        document.getElementById('noContactsMsg').style.display = 'block';
    } else {
        document.getElementById('noContactsMsg').style.display = 'none';
        filtered.forEach(contact => {
            const card = createContactCard(contact);
            mainContainer.innerHTML += card;
        });
    }

    // --- 2. RENDER WIDGETS ---
    const favs = contacts.filter(c => c.isFav);
    const emergencies = contacts.filter(c => c.isEmergency);

    // Favorites Widget
    if (favs.length === 0) {
        document.getElementById('noFavMsg').style.display = 'block';
    } else {
        document.getElementById('noFavMsg').style.display = 'none';
        favs.forEach(c => favContainer.innerHTML += createWidgetRow(c));
    }

    // Emergency Widget
    if (emergencies.length === 0) {
        document.getElementById('noEmergencyMsg').style.display = 'block';
    } else {
        document.getElementById('noEmergencyMsg').style.display = 'none';
        emergencies.forEach(c => emergencyContainer.innerHTML += createWidgetRow(c));
    }

    updateStats();
}

// HTML Generators structure
function createContactCard(contact) {
    const safeName = escapeHtml(contact.name);
    const safeGroup = contact.group ? `<span class="group-badge">${escapeHtml(contact.group)}</span>` : '';
    
    // Avatar
    let avatarHtml;
    if (contact.photo) {
        avatarHtml = `<div class="c-avatar-large" style="background-image: url('${contact.photo}');"></div>`;
    } else {
        avatarHtml = `<div class="c-avatar-large" style="background-color: var(--primary);">${getInitials(safeName)}</div>`;
    }

    // Favorite & Emergency States
    const favClass = contact.isFav ? 'fa-solid text-yellow-400' : 'fa-regular';
    const emergencyClass = contact.isEmergency ? 'fa-solid text-red-500' : 'fa-regular';

    return `
        <div class="contact-card-new">
            <div class="c-header">
                ${avatarHtml}
                <div class="c-header-info">
                    <div class="name-group-row">
                        <h4>${safeName}</h4>
                        ${safeGroup}
                    </div>
                    <div class="c-phone-badge">
                        <i class="fa-solid fa-phone"></i>
                        <span>${escapeHtml(contact.phone)}</span>
                    </div>
                </div>
            </div>
            
            <div class="c-body">
                ${contact.email ? `
                <div class="c-row">
                    <div class="icon-box purple"><i class="fa-solid fa-envelope"></i></div>
                    <span>${escapeHtml(contact.email)}</span>
                </div>` : ''}
                
                ${contact.address ? `
                <div class="c-row">
                    <div class="icon-box green"><i class="fa-solid fa-location-dot"></i></div>
                    <span>${escapeHtml(contact.address)}</span>
                </div>` : ''}
            </div>

            <div class="c-footer">
                <div class="c-footer-left">
                    <a href="tel:${escapeHtml(contact.phone)}" class="action-btn green-btn"><i class="fa-solid fa-phone"></i></a>
                    ${contact.email ? `<a href="mailto:${escapeHtml(contact.email)}" class="action-btn purple-btn"><i class="fa-solid fa-envelope"></i></a>` : ''}
                </div>
                <div class="c-footer-right">
                    <button onclick="toggleFav(${contact.id})" class="icon-toggle"><i class="${favClass} fa-star"></i></button>
                    <button onclick="toggleEmergency(${contact.id})" class="icon-toggle"><i class="${emergencyClass} fa-heart"></i></button>
                    <button onclick="prepareEdit(${contact.id})" class="icon-toggle"><i class="fa-solid fa-pen"></i></button>
                    <button onclick="deleteContact(${contact.id})" class="icon-toggle delete"><i class="fa-solid fa-trash"></i></button>
                </div>
            </div>
        </div>
    `;
}

function toggleFav(id) {
    const contact = contacts.find(c => c.id === id);
    if(contact) {
        contact.isFav = !contact.isFav;
        saveToLocal();
        displayContacts();
    }
}

function toggleEmergency(id) {
    const contact = contacts.find(c => c.id === id);
    if(contact) {
        contact.isEmergency = !contact.isEmergency;
        saveToLocal();
        displayContacts();
    }
}

function createWidgetRow(contact) {
    const safeName = escapeHtml(contact.name);
    
    let avatarHtml;
    if (contact.photo) {
        avatarHtml = `<div class="w-avatar" style="background-image: url('${contact.photo}'); background-size: cover; background-position: center; color: transparent;"></div>`;
    } else {
        avatarHtml = `<div class="w-avatar">${getInitials(safeName)}</div>`;
    }

    return `
        <div class="w-item">
            ${avatarHtml}
            <div class="w-info">
                <h5>${safeName}</h5>
                <p>${escapeHtml(contact.phone)}</p>
            </div>
            <div class="w-action">
                <button class="btn-icon" onclick="prepareEdit(${contact.id})"><i class="fa-solid fa-pen"></i></button>
            </div>
        </div>
    `;
}

function deleteContact(id) {
    Swal.fire({
        title: 'Delete Contact?',
        text: "This action cannot be undone.",
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#ef4444',
        cancelButtonColor: '#374151',
        confirmButtonText: 'Delete'
    }).then((result) => {
        if (result.isConfirmed) {
            contacts = contacts.filter(c => c.id !== id);
            saveToLocal();
            displayContacts();
            
            Swal.fire({
                icon: 'success',
                title: 'Deleted!',
                text: 'Contact has been deleted.',
                confirmButtonColor: '#16a34a',
                confirmButtonText: 'OK'
            });
        }
    });
}

function prepareEdit(id) {
    const contact = contacts.find(c => c.id === id);
    if (!contact) return;

    document.getElementById('name').value = contact.name || '';
    document.getElementById('phone').value = contact.phone || '';
    document.getElementById('email').value = contact.email || '';
    document.getElementById('address').value = contact.address || '';
    document.getElementById('group').value = contact.group || '';
    document.getElementById('notes').value = contact.notes || '';
    document.getElementById('isFav').checked = contact.isFav;
    document.getElementById('isEmergency').checked = contact.isEmergency;

    // Handle Photo
    currentPhotoBase64 = contact.photo || null;
    const preview = document.getElementById('photoPreview');
    if (currentPhotoBase64) {
        preview.innerHTML = `<img src="${currentPhotoBase64}" alt="Preview">`;
    } else {
        preview.innerHTML = `<i class="fa-solid fa-user"></i>`;
    }

    currentContactId = id;
    editMode = true;
    
    // Update Modal Title
    document.querySelector('.modal-header h2').innerText = 'Edit Contact';
    openModal(true); // pass true to skip reset
}

function updateStats() {
    document.getElementById('count-total').innerText = contacts.length;
    document.getElementById('text-count-total').innerText = contacts.length; // Header text
    document.getElementById('count-fav').innerText = contacts.filter(c => c.isFav).length;
    document.getElementById('count-emergency').innerText = contacts.filter(c => c.isEmergency).length;
}

function searchContacts() {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(displayContacts, 300);
}

// --- MODAL ---
function openModal(skipReset = false) {
    const modal = document.getElementById('contactModal');
    modal.style.display = 'flex';
    
    if (!skipReset && !editMode) {
        document.getElementById('name').value = '';
        document.getElementById('phone').value = '';
        document.getElementById('email').value = '';
        document.getElementById('address').value = '';
        document.getElementById('group').value = '';
        document.getElementById('notes').value = '';
        document.getElementById('isFav').checked = false;
        document.getElementById('isEmergency').checked = false;
        
        clearNameError();
        clearPhoneError();
        clearEmailError();

        // Reset Photo
        currentPhotoBase64 = null;
        document.getElementById('photoPreview').innerHTML = `<i class="fa-solid fa-user"></i>`;
        
        document.querySelector('.modal-header h2').innerText = 'Add New Contact';
    }
}

function closeModal() {
    document.getElementById('contactModal').style.display = 'none';
    editMode = false;
    currentContactId = null;
    currentPhotoBase64 = null;
}

// Close on outside click
window.onclick = function(e) {
    const modal = document.getElementById('contactModal');
    if (e.target === modal) closeModal();
}

function showPhoneError(msg) {
    const input = document.getElementById('phone');
    const errorSpan = document.getElementById('phoneError');
    
    input.classList.add('input-error');
    errorSpan.innerText = msg;
    errorSpan.style.display = 'block';
}

function clearPhoneError() {
    const input = document.getElementById('phone');
    const errorSpan = document.getElementById('phoneError');
    
    input.classList.remove('input-error');
    errorSpan.style.display = 'none';
}

// Real-time Phone Validation
document.getElementById('phone').addEventListener('input', function(e) {
    const val = e.target.value;
    
    // Clear if empty (let required check handle it on save) or if acting normal
    if (val === '') {
        clearPhoneError();
        return;
    }

    // Check 1: Non-digits
    if (/[^0-9]/.test(val)) {
        showPhoneError('Please enter a valid Egyptian phone number');
        return;
    }

    // Check 2: Starts with 01
    // If length is 1, must be '0'. If length >= 2, must be '01'
    if (val.length >= 1 && val[0] !== '0') {
        showPhoneError('Please enter a valid Egyptian phone number');
        return;
    }
    if (val.length >= 2 && val.substring(0, 2) !== '01') {
        showPhoneError('Please enter a valid Egyptian phone number');
        return;
    }

    // Check 3: Length limit (optional immediate feedback)
    if (val.length > 11) {
        showPhoneError('Please enter a valid Egyptian phone number');
        return;
    }

    // If all good so far
    clearPhoneError();
});

// Name Validation Helper
function showNameError(msg) {
    const input = document.getElementById('name');
    const errorSpan = document.getElementById('nameError');
    input.classList.add('input-error');
    errorSpan.innerText = msg;
    errorSpan.style.display = 'block';
}

function clearNameError() {
    const input = document.getElementById('name');
    const errorSpan = document.getElementById('nameError');
    input.classList.remove('input-error');
    errorSpan.style.display = 'none';
}

// Email Validation Helper
function showEmailError(msg) {
    const input = document.getElementById('email');
    const errorSpan = document.getElementById('emailError');
    input.classList.add('input-error');
    errorSpan.innerText = msg;
    errorSpan.style.display = 'block';
}

function clearEmailError() {
    const input = document.getElementById('email');
    const errorSpan = document.getElementById('emailError');
    input.classList.remove('input-error');
    errorSpan.style.display = 'none';
}

// Real-time Name Validation
document.getElementById('name').addEventListener('input', function(e) {
    const val = e.target.value;

    if (val.trim() === '') {
        clearNameError();
        return;
    }

    // Check 1: Letters only (English + Arabic + spaces)
    if (/[^a-zA-Z\u0600-\u06FF\s]/.test(val)) {
        showNameError('Name should contain only letters');
        return;
    }

    // Check 2: Minimum Length (>= 3)
    if (val.trim().length < 3) {
        showNameError('Name is too short (min 3 chars)');
        return;
    }

    // Check 3: Repetitive Characters (e.g., "aaaa")
    if (/(.)\1{3,}/.test(val)) {
        showNameError('Name contains repetitive characters');
        return;
    }

    // Check 4: Duplication
    const nameExists = contacts.some(c => c.name.toLowerCase() === val.trim().toLowerCase() && c.id !== currentContactId);
    if (nameExists) {
        showNameError('Name already exists');
        return;
    }

    clearNameError();
});

// Real-time Email Validation
document.getElementById('email').addEventListener('input', function(e) {
    const val = e.target.value.trim();
    if (val === '') {
        clearEmailError();
        return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(val)) {
        showEmailError('Please enter a valid email');
    } else {
        clearEmailError();
    }
});