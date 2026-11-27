/* =====================================================
   GRADEFLOW JAVASCRIPT (local browser storage version)
   HTML: <script type="module" src="JavaScript.js"></script>
===================================================== */

/* ================= STORAGE (data is kept in this browser only) ================= */

const STORAGE_KEY = "gradeflowDatabase";


/* ================= DEFAULT DATA (first run only) ================= */

const defaultDatabase = {

    accounts: [
        {
            id: "A1",
            username: "superadmin",
            password: "admin123",
            name: "Super Administrator",
            role: "Super Admin",
            active: true
        },
        {
            id: "A2",
            username: "admin",
            password: "admin123",
            name: "Normal Administrator",
            role: "Normal Admin",
            active: true
        },
        {
            id: "A3",
            username: "kenneth",
            password: "ken123",
            name: "cannotsui",
            role: "Teacher/TC",
            active: true
        }
    ],

    sections: [
        {
            id: "S1",
            name: "ICT 12-RESOURCEFUL",
            teacherId: "A3"
        }
    ],

    students: [
        {
            id: "ST1",
            studentNumber: "01",
            name: "KYLE ASIS",
            sectionId: "S1",
            teacherId: "A3"
        }
    ]
};


/* ================= LOAD DATABASE ================= */

let database = { accounts: [], sections: [], students: [], gradebooks: [] };
let currentUser = null;


function loadDatabase() {

    let needsSave = false;

    try {

        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");

        if (saved) {
            database = {
                accounts: saved.accounts || [],
                sections: saved.sections || [],
                students: saved.students || [],
                gradebooks: saved.gradebooks || []
            };
        }

    } catch (error) {

        console.error("Failed to read saved data:", error);
    }

    // First run: add the default data
    if (!database.accounts.some(a => a.username === "superadmin")) {

        for (const name of ["accounts", "sections", "students"]) {
            for (const item of defaultDatabase[name]) {
                if (!database[name].some(x => x.id === item.id)) {
                    database[name].push(structuredClone(item));
                }
            }
        }

        needsSave = true;
    }

    // Fix the old role "Teacher" -> "Teacher/TC"
    database.accounts.forEach(account => {
        if (account.role === "Teacher") {
            account.role = "Teacher/TC";
            needsSave = true;
        }
    });

    if (needsSave) {
        saveDatabase();
    }
}


/* ================= SAVE ================= */

async function saveDatabase() {

    try {

        localStorage.setItem(STORAGE_KEY, JSON.stringify(database));

    } catch (error) {

        console.error("Failed to save data:", error);
        showToast("Failed to save data in this browser.");
    }
}


/* ================= HELPERS ================= */

function getTeacherName(id) {

    const teacher = database.accounts.find(
        account => account.id === id && account.role === "Teacher/TC"
    );

    return teacher ? teacher.name : "Unassigned";
}


function getSectionName(id) {

    const section = database.sections.find(section => section.id === id);

    return section ? section.name : "Unassigned";
}


function isAdmin() {

    return (
        currentUser &&
        (
            currentUser.role === "Super Admin" ||
            currentUser.role === "Normal Admin"
        )
    );
}


function isTeacher() {
    return currentUser && currentUser.role === "Teacher/TC";
}


function esc(value) {

    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}


// Sections handled by the logged-in teacher (all sections for admins)
function visibleSections() {

    if (isTeacher()) {
        return database.sections.filter(s => s.teacherId === currentUser.id);
    }

    return database.sections;
}


// Students handled by the logged-in teacher: in one of their sections,
// or directly assigned to them (all students for admins)
function visibleStudents() {

    if (!isTeacher()) {
        return database.students;
    }

    const mySections = visibleSections().map(s => s.id);

    return database.students.filter(
        s => s.teacherId === currentUser.id || mySections.includes(s.sectionId)
    );
}


function canManageStudents() {
    return isAdmin();
}


function canManageSections() {
    return isAdmin();
}


function canManageAccounts() {
    return isAdmin();
}


/* =====================================================
   LOGIN
===================================================== */

document
    .getElementById("loginForm")
    .addEventListener("submit", function (event) {

        event.preventDefault();

        const username =
            document.getElementById("username").value.trim();

        const password =
            document.getElementById("password").value;

        const account = database.accounts.find(
            account =>
                account.username === username &&
                account.password === password
        );

        if (!account) {
            showToast("Invalid username or password.");
            return;
        }

        if (!account.active) {
            showToast("This account is inactive.");
            return;
        }

        currentUser = account;

        sessionStorage.setItem(
            "gradeflowSession",
            JSON.stringify({ id: account.id })
        );

        document.getElementById("loginPage").style.display = "none";
        document.getElementById("app").style.display = "block";

        updateUserInterface();
        renderAll();
        showPage("dashboard");

        showToast("Login successful!");
    });


/* ================= USER INTERFACE ================= */

function updateUserInterface() {

    const accountNav = document.querySelector('[data-page="accounts"]');

    if (isTeacher()) {
        accountNav.style.display = "none";
    } else {
        accountNav.style.display = "flex";
    }

    // Teachers can't add/remove students or sections (admin only)
    document.getElementById("addStudentButton").style.display =
        canManageStudents() ? "" : "none";

    document.getElementById("addSectionButton").style.display =
        canManageSections() ? "" : "none";

    // Dashboard wording for teachers
    const labels = {
        totalStudents: isTeacher() ? "My Students" : "Total Students",
        totalSections: isTeacher() ? "My Sections" : "Total Sections",
        totalTeachers: isTeacher() ? "Gradebook Columns" : "Total Teachers",
        activeAccounts: isTeacher() ? "Students Graded" : "Active Accounts"
    };

    Object.entries(labels).forEach(([id, text]) => {
        document.getElementById(id).previousElementSibling.textContent = text;
    });
}


/* =====================================================
   NAVIGATION
===================================================== */

document
    .querySelectorAll(".nav-item[data-page]")
    .forEach(item => {

        item.addEventListener("click", function () {

            const page = this.getAttribute("data-page");

            showPage(page);
        });
    });


function showPage(page) {

    // Teachers may not open the accounts page
    if (page === "accounts" && isTeacher()) {
        showToast("You do not have permission.");
        page = "dashboard";
    }

    if (page === "gradebook") {
        renderGradebook();
    }

    document
        .querySelectorAll(".nav-item")
        .forEach(item => item.classList.remove("active"));

    const selectedNav =
        document.querySelector(`.nav-item[data-page="${page}"]`);

    if (selectedNav) {
        selectedNav.classList.add("active");
    }

    document
        .querySelectorAll(".page")
        .forEach(section => section.classList.remove("active"));

    document
        .getElementById(page + "Page")
        .classList.add("active");

    const titles = {
        dashboard: "Dashboard",
        students: "Students",
        sections: "Sections",
        gradebook: "Gradebook",
        accounts: "Manage Accounts"
    };

    document.getElementById("pageTitle").textContent = titles[page];
}


/* =====================================================
   SIDEBAR
===================================================== */

document
    .getElementById("sidebarToggle")
    .addEventListener("click", function () {

        document.getElementById("sidebar").classList.toggle("collapsed");
    });


document
    .getElementById("sidebarHide")
    .addEventListener("click", function () {

        document.getElementById("sidebar").classList.toggle("hidden");
    });


/* =====================================================
   LOGOUT
===================================================== */

document
    .getElementById("logoutButton")
    .addEventListener("click", function () {

        flushGradebookSave();

        currentUser = null;

        sessionStorage.removeItem("gradeflowSession");

        showPage("dashboard");

        document.getElementById("app").style.display = "none";
        document.getElementById("loginPage").style.display = "flex";

        document.getElementById("username").value = "";
        document.getElementById("password").value = "";
    });


/* =====================================================
   DASHBOARD
===================================================== */

function renderDashboard() {

    const students = visibleStudents();

    document.getElementById("totalStudents").textContent = students.length;

    document.getElementById("totalSections").textContent =
        visibleSections().length;

    if (isTeacher()) {

        const mine = database.gradebooks.filter(
            gb => visibleSections().some(s => s.id === gb.sectionId)
        );

        document.getElementById("totalTeachers").textContent =
            mine.reduce((sum, gb) => sum + (gb.columns || []).length, 0);

        document.getElementById("activeAccounts").textContent =
            mine.reduce((sum, gb) => sum + Object.keys(gb.results || {}).length, 0);

    } else {

        document.getElementById("totalTeachers").textContent =
            database.accounts.filter(
                account => account.role === "Teacher/TC"
            ).length;

        document.getElementById("activeAccounts").textContent =
            database.accounts.filter(account => account.active).length;
    }
}


/* =====================================================
   STUDENTS
===================================================== */

function renderStudents(search = "") {

    const table = document.getElementById("studentsTable");

    table.innerHTML = "";

    let students = visibleStudents();

    search = search.toLowerCase();

    students = students.filter(student =>

        student.name.toLowerCase().includes(search) ||

        student.studentNumber.toLowerCase().includes(search) ||

        getSectionName(student.sectionId).toLowerCase().includes(search)
    );

    students.forEach(student => {

        const row = document.createElement("tr");

        let actions = "View only";

        if (canManageStudents()) {

            actions = `
                <button class="small-btn edit-btn"
                    onclick="editStudent('${student.id}')">
                    Edit
                </button>

                <button class="small-btn delete-btn"
                    onclick="deleteStudent('${student.id}')">
                    Delete
                </button>
            `;
        }

        row.innerHTML = `
            <td>${student.studentNumber}</td>
            <td>${student.name}</td>
            <td>${getSectionName(student.sectionId)}</td>
            <td>${getTeacherName(student.teacherId)}</td>
            <td>${actions}</td>
        `;

        table.appendChild(row);
    });
}


/* ================= ADD STUDENT ================= */

document
    .getElementById("addStudentButton")
    .addEventListener("click", function () {

        if (!canManageStudents()) {
            showToast("You do not have permission.");
            return;
        }

        openStudentModal();
    });


// Next student number for a section: highest existing number + 1 (01, 02, 03 ...)
function nextStudentNumber(sectionId) {

    const numbers = database.students
        .filter(st => st.sectionId === sectionId)
        .map(st => parseInt(st.studentNumber, 10))
        .filter(n => !Number.isNaN(n));

    const next = (numbers.length ? Math.max(...numbers) : 0) + 1;

    return String(next).padStart(2, "0");
}


function openStudentModal(student = null) {

    const isEdit = student !== null;

    document.getElementById("modalTitle").textContent =
        isEdit ? "Edit Student" : "Add Student";

    let sectionOptions = "";

    database.sections.forEach(section => {

        sectionOptions += `
            <option value="${section.id}"
                ${isEdit && student.sectionId === section.id ? "selected" : ""}>
                ${section.name}
            </option>
        `;
    });

    let teacherOptions = "";

    database.accounts
        .filter(account => account.role === "Teacher/TC")
        .forEach(teacher => {

            teacherOptions += `
                <option value="${teacher.id}"
                    ${isEdit && student.teacherId === teacher.id ? "selected" : ""}>
                    ${teacher.name}
                </option>
            `;
        });

    document.getElementById("modalBody").innerHTML = `

        <div class="form-group">
            <label>Full Name</label>
            <input id="studentNameInput"
                value="${isEdit ? student.name : ""}"
                placeholder="Enter full name">
        </div>

        <div class="form-group">
            <label>Section</label>
            <select id="studentSectionInput">
                ${sectionOptions}
            </select>
        </div>

        <div class="form-group">
            <label>Teacher/TC</label>
            <select id="studentTeacherInput">
                ${teacherOptions}
            </select>
        </div>

        <div class="modal-actions">

            <button class="primary-btn"
                onclick="${isEdit ? `saveStudent('${student.id}')` : "saveStudent()"}">
                Save
            </button>

            <button class="primary-btn cancel-btn"
                onclick="closeModal()">
                Cancel
            </button>

        </div>
    `;

    document.getElementById("modal").classList.add("show");
}


/* ================= SAVE STUDENT ================= */

async function saveStudent(id = null) {

    const name =
        document.getElementById("studentNameInput").value.trim();

    const sectionId =
        document.getElementById("studentSectionInput").value;

    // the number is automatic: kept as-is when editing, generated when adding
    const existing = id ? database.students.find(st => st.id === id) : null;

    const studentNumber = existing ? existing.studentNumber : nextStudentNumber(sectionId);

    const teacherId =
        document.getElementById("studentTeacherInput").value;

    if (!studentNumber || !name || !sectionId || !teacherId) {
        showToast("Please complete all fields.");
        return;
    }

    if (id) {

        const student = database.students.find(student => student.id === id);

        student.studentNumber = studentNumber;
        student.name = name;
        student.sectionId = sectionId;
        student.teacherId = teacherId;

        showToast("Student updated.");

    } else {

        database.students.push({
            id: "ST" + Date.now(),
            studentNumber,
            name,
            sectionId,
            teacherId
        });

        showToast("Student added.");
    }

    await saveDatabase();

    closeModal();
    renderAll();
}


/* ================= EDIT STUDENT ================= */

function editStudent(id) {

    if (!canManageStudents()) {
        showToast("You do not have permission.");
        return;
    }

    const student = database.students.find(student => student.id === id);

    if (student) {
        openStudentModal(student);
    }
}


/* ================= DELETE STUDENT ================= */

async function deleteStudent(id) {

    if (!canManageStudents()) {
        showToast("You do not have permission.");
        return;
    }

    if (!confirm("Are you sure you want to delete this student?")) {
        return;
    }

    database.students = database.students.filter(student => student.id !== id);

    await saveDatabase();

    renderAll();

    showToast("Student deleted.");
}


/* =====================================================
   SECTIONS
===================================================== */

const closedGradeGroups = new Set(); // groups with sections are open unless the user closed them
const openSectionRows = new Set();

// remember which dropdowns the user has opened
document.getElementById("sectionsList").addEventListener("toggle", e => {

    const el = e.target;

    if (el.dataset.grade) {
        el.open ? closedGradeGroups.delete(el.dataset.grade) : closedGradeGroups.add(el.dataset.grade);
    }

    if (el.dataset.section) {
        el.open ? openSectionRows.add(el.dataset.section) : openSectionRows.delete(el.dataset.section);
    }
}, true);


function renderSections(search = "") {

    const list = document.getElementById("sectionsList");

    search = search.toLowerCase();

    const sections = visibleSections().filter(
        section => section.name.toLowerCase().includes(search)
    );

    const groups = Array.from({ length: 12 }, (_, i) => "G" + (i + 1));

    if (sections.some(s => !sectionGrade(s))) {
        groups.push("");
    }

    // teachers only see the grade levels they actually have sections in
    const shownGroups = isTeacher()
        ? groups.filter(g => sections.some(s => sectionGrade(s) === g))
        : groups;

    if (isTeacher() && !shownGroups.length) {
        list.innerHTML = `<p class="grade-empty">No sections are assigned to you yet. Ask an administrator to assign you to a section.</p>`;
        return;
    }

    list.innerHTML = shownGroups.map(g => {

        const inGrade = sections.filter(s => sectionGrade(s) === g);
        const label = g ? `${g} — Grade ${g.slice(1)}` : "No grade level";

        const rows = inGrade.map(section => {

            const students = database.students
                .filter(st => st.sectionId === section.id)
                .sort((a, b) => String(a.studentNumber).localeCompare(String(b.studentNumber), undefined, { numeric: true }));

            const actions = canManageSections() ? `
                <button class="small-btn edit-btn"
                    onclick="event.preventDefault(); event.stopPropagation(); editSection('${section.id}')">Edit</button>
                <button class="small-btn delete-btn"
                    onclick="event.preventDefault(); event.stopPropagation(); deleteSection('${section.id}')">Delete</button>
            ` : "";

            const studentRows = students.length
                ? `<table class="mini-table"><thead><tr><th>No.</th><th>Name</th></tr></thead><tbody>${
                    students.map(st => `<tr><td>${esc(st.studentNumber)}</td><td>${esc(st.name)}</td></tr>`).join("")
                  }</tbody></table>`
                : `<p class="grade-empty">No students in this section yet.</p>`;

            const searching = search !== "" || openSectionRows.has(section.id);

            return `
                <details class="section-item" data-section="${esc(section.id)}" ${searching ? "open" : ""}>
                    <summary>
                        <span class="section-name">${esc(section.name)}</span>
                        <span class="section-meta">${esc(getTeacherName(section.teacherId))} · ${students.length} student(s)</span>
                        <span class="section-actions">${actions}</span>
                    </summary>
                    <div class="section-body">${studentRows}</div>
                </details>`;
        }).join("");

        const isOpen = inGrade.length > 0 && (search !== "" || !closedGradeGroups.has(g || "none"));

        return `
            <details class="grade-group" data-grade="${g || "none"}" ${isOpen ? "open" : ""}>
                <summary>
                    <span class="grade-title">${label}</span>
                    <span class="grade-count">${inGrade.length} section(s)</span>
                </summary>
                <div class="grade-body">
                    ${rows || `<p class="grade-empty">No sections yet.</p>`}
                </div>
            </details>`;
    }).join("");
}


/* ================= ADD SECTION ================= */

document
    .getElementById("addSectionButton")
    .addEventListener("click", function () {

        if (!canManageSections()) {
            showToast("You do not have permission.");
            return;
        }

        openSectionModal();
    });


function openSectionModal(section = null) {

    const isEdit = section !== null;

    document.getElementById("modalTitle").textContent =
        isEdit ? "Edit Section" : "Add Section";

    let teacherOptions = "";

    database.accounts
        .filter(account => account.role === "Teacher/TC")
        .forEach(teacher => {

            teacherOptions += `
                <option value="${teacher.id}"
                    ${isEdit && section.teacherId === teacher.id ? "selected" : ""}>
                    ${teacher.name}
                </option>
            `;
        });

    const currentGrade = isEdit ? sectionGrade(section) : "";

    let gradeOptions = `<option value="">— none —</option>`;

    for (let i = 1; i <= 12; i++) {
        gradeOptions += `<option value="G${i}" ${currentGrade === "G" + i ? "selected" : ""}>Grade ${i} (G${i})</option>`;
    }

    document.getElementById("modalBody").innerHTML = `

        <div class="form-group">
            <label>Section Name</label>
            <input id="sectionNameInput"
                value="${isEdit ? section.name : ""}"
                placeholder="Example: ICT 12-A">
        </div>

        <div class="form-group">
            <label>Grade Level</label>
            <select id="sectionGradeInput">
                ${gradeOptions}
            </select>
        </div>

        <div class="form-group">
            <label>Teacher/TC</label>
            <select id="sectionTeacherInput">
                ${teacherOptions}
            </select>
        </div>

        <div class="modal-actions">

            <button class="primary-btn"
                onclick="${isEdit ? `saveSection('${section.id}')` : "saveSection()"}">
                Save
            </button>

            <button class="primary-btn cancel-btn"
                onclick="closeModal()">
                Cancel
            </button>

        </div>
    `;

    document.getElementById("modal").classList.add("show");
}


/* ================= SAVE SECTION ================= */

async function saveSection(id = null) {

    const name =
        document.getElementById("sectionNameInput").value.trim();

    const teacherId =
        document.getElementById("sectionTeacherInput").value;

    const grade =
        document.getElementById("sectionGradeInput").value;

    if (!name || !teacherId) {
        showToast("Please complete all fields.");
        return;
    }

    if (id) {

        const section = database.sections.find(section => section.id === id);

        section.name = name;
        section.teacherId = teacherId;
        section.grade = grade;

        database.students
            .filter(student => student.sectionId === id)
            .forEach(student => {
                student.teacherId = teacherId;
            });

        showToast("Section updated.");

    } else {

        database.sections.push({
            id: "S" + Date.now(),
            name,
            grade,
            teacherId
        });

        showToast("Section added.");
    }

    await saveDatabase();

    closeModal();
    renderAll();
}


/* ================= EDIT SECTION ================= */

function editSection(id) {

    if (!canManageSections()) {
        showToast("You do not have permission.");
        return;
    }

    const section = database.sections.find(section => section.id === id);

    if (section) {
        openSectionModal(section);
    }
}


/* ================= DELETE SECTION ================= */

async function deleteSection(id) {

    if (!canManageSections()) {
        showToast("You do not have permission.");
        return;
    }

    if (database.students.some(student => student.sectionId === id)) {
        showToast("Cannot delete a section with students.");
        return;
    }

    if (!confirm("Are you sure you want to delete this section?")) {
        return;
    }

    database.sections = database.sections.filter(section => section.id !== id);

    // remove this section's gradebooks too
    database.gradebooks = database.gradebooks.filter(gb => gb.sectionId !== id);

    await saveDatabase();

    renderAll();

    showToast("Section deleted.");
}


/* =====================================================
   ACCOUNTS
===================================================== */

function renderAccounts(search = "") {

    const table = document.getElementById("accountsTable");

    table.innerHTML = "";

    search = search.toLowerCase();

    const accounts = database.accounts.filter(account =>

        account.username.toLowerCase().includes(search) ||

        account.name.toLowerCase().includes(search) ||

        account.role.toLowerCase().includes(search)
    );

    accounts.forEach(account => {

        const row = document.createElement("tr");

        const status = account.active
            ? `<span class="badge badge-active">Active</span>`
            : `<span class="badge badge-inactive">Inactive</span>`;

        const toggleButton = `
            <button class="small-btn toggle-btn"
                onclick="toggleAccount('${account.id}')">
                ${account.active ? "Deactivate" : "Activate"}
            </button>
        `;

        const editButton = `
            <button class="small-btn edit-btn"
                onclick="editAccount('${account.id}')">
                Edit
            </button>
        `;

        const deleteButton = `
            <button class="small-btn delete-btn"
                onclick="deleteAccount('${account.id}')">
                Delete
            </button>
        `;

        let actions = "";

        if (currentUser.role === "Super Admin") {

            actions = editButton + toggleButton + deleteButton;

        } else if (currentUser.role === "Normal Admin") {

            if (account.role === "Teacher/TC") {
                actions = editButton + toggleButton;
            } else {
                actions = "No permission";
            }
        }

        row.innerHTML = `
            <td>${account.username}</td>
            <td>${account.name}</td>
            <td>${account.role}</td>
            <td>${status}</td>
            <td>${actions}</td>
        `;

        table.appendChild(row);
    });
}


/* ================= ADD ACCOUNT ================= */

document
    .getElementById("addAccountButton")
    .addEventListener("click", function () {

        if (!canManageAccounts()) {
            showToast("You do not have permission.");
            return;
        }

        openAccountModal();
    });


function openAccountModal(account = null) {

    const isEdit = account !== null;

    document.getElementById("modalTitle").textContent =
        isEdit ? "Edit Account" : "Add Account";

    let roleOptions = "";

    if (currentUser.role === "Super Admin") {

        roleOptions = `
            <option value="Normal Admin">Normal Admin</option>
            <option value="Teacher/TC">Teacher/TC</option>
        `;

    } else {

        roleOptions = `
            <option value="Teacher/TC">Teacher/TC</option>
        `;
    }

    document.getElementById("modalBody").innerHTML = `

        <div class="form-group">
            <label>Full Name</label>
            <input id="accountNameInput"
                value="${isEdit ? account.name : ""}"
                placeholder="Enter full name">
        </div>

        <div class="form-group">
            <label>Username</label>
            <input id="accountUsernameInput"
                value="${isEdit ? account.username : ""}"
                placeholder="Enter username">
        </div>

        <div class="form-group">
            <label>Password</label>
            <input type="password"
                id="accountPasswordInput"
                value="${isEdit ? account.password : ""}"
                placeholder="Enter password">
        </div>

        <div class="form-group">
            <label>Role</label>
            <select id="accountRoleInput">
                ${roleOptions}
            </select>
        </div>

        <div class="modal-actions">

            <button class="primary-btn"
                onclick="${isEdit ? `saveAccount('${account.id}')` : "saveAccount()"}">
                Save
            </button>

            <button class="primary-btn cancel-btn"
                onclick="closeModal()">
                Cancel
            </button>

        </div>
    `;

    if (isEdit) {
        document.getElementById("accountRoleInput").value = account.role;
    }

    document.getElementById("modal").classList.add("show");
}


/* ================= SAVE ACCOUNT ================= */

async function saveAccount(id = null) {

    const name =
        document.getElementById("accountNameInput").value.trim();

    const username =
        document.getElementById("accountUsernameInput").value.trim();

    const password =
        document.getElementById("accountPasswordInput").value;

    const role =
        document.getElementById("accountRoleInput").value;

    if (!name || !username || !password || !role) {
        showToast("Please complete all fields.");
        return;
    }

    const duplicate = database.accounts.find(
        account => account.username === username && account.id !== id
    );

    if (duplicate) {
        showToast("Username already exists.");
        return;
    }

    if (id) {

        const account = database.accounts.find(account => account.id === id);

        if (
            currentUser.role === "Normal Admin" &&
            account.role !== "Teacher/TC"
        ) {
            showToast("You cannot edit this account.");
            return;
        }

        account.name = name;
        account.username = username;
        account.password = password;
        account.role = role;

        showToast("Account updated.");

    } else {

        database.accounts.push({
            id: "A" + Date.now(),
            name,
            username,
            password,
            role,
            active: true
        });

        showToast("Account created.");
    }

    await saveDatabase();

    closeModal();
    renderAll();
}


/* ================= EDIT ACCOUNT ================= */

function editAccount(id) {

    const account = database.accounts.find(account => account.id === id);

    if (!account) {
        return;
    }

    if (
        currentUser.role === "Normal Admin" &&
        account.role !== "Teacher/TC"
    ) {
        showToast("You cannot edit this account.");
        return;
    }

    openAccountModal(account);
}


/* ================= TOGGLE ACCOUNT ================= */

async function toggleAccount(id) {

    const account = database.accounts.find(account => account.id === id);

    if (!account) {
        return;
    }

    if (
        currentUser.role === "Normal Admin" &&
        account.role !== "Teacher/TC"
    ) {
        showToast("You cannot manage this account.");
        return;
    }

    account.active = !account.active;

    await saveDatabase();

    renderAll();

    showToast(
        account.active
            ? "Account activated."
            : "Account deactivated."
    );
}


/* ================= DELETE ACCOUNT ================= */

async function deleteAccount(id) {

    if (currentUser.role !== "Super Admin") {
        showToast("Only Super Admin can delete accounts.");
        return;
    }

    const account = database.accounts.find(account => account.id === id);

    if (!account) {
        return;
    }

    if (account.id === currentUser.id) {
        showToast("You cannot delete your own account.");
        return;
    }

    if (!confirm("Are you sure you want to delete this account?")) {
        return;
    }

    database.accounts = database.accounts.filter(account => account.id !== id);

    database.sections.forEach(section => {
        if (section.teacherId === id) {
            section.teacherId = "";
        }
    });

    database.students.forEach(student => {
        if (student.teacherId === id) {
            student.teacherId = "";
        }
    });

    await saveDatabase();

    renderAll();

    showToast("Account deleted.");
}


/* =====================================================
   MODAL
===================================================== */

document
    .getElementById("closeModal")
    .addEventListener("click", closeModal);


function closeModal() {

    document.getElementById("modal").classList.remove("show");
}


document
    .getElementById("modal")
    .addEventListener("click", function (event) {

        if (event.target === this) {
            closeModal();
        }
    });


/* =====================================================
   SEARCH
===================================================== */

document
    .getElementById("studentSearch")
    .addEventListener("input", function () {
        renderStudents(this.value);
    });


document
    .getElementById("sectionSearch")
    .addEventListener("input", function () {
        renderSections(this.value);
    });


document
    .getElementById("accountSearch")
    .addEventListener("input", function () {
        renderAccounts(this.value);
    });


/* =====================================================
   TOAST
===================================================== */

function showToast(message) {

    const toast = document.getElementById("toast");

    toast.textContent = message;

    toast.classList.add("show");

    setTimeout(function () {
        toast.classList.remove("show");
    }, 2500);
}


/* =====================================================
   DARK MODE
===================================================== */

const darkModeButton = document.getElementById("darkModeButton");

if (localStorage.getItem("gradeflowDarkMode") === "enabled") {

    document.body.classList.add("dark-mode");

    darkModeButton.textContent = "☀️";
}


darkModeButton.addEventListener("click", function () {

    document.body.classList.toggle("dark-mode");

    const enabled = document.body.classList.contains("dark-mode");

    if (enabled) {

        darkModeButton.textContent = "☀️";

        localStorage.setItem("gradeflowDarkMode", "enabled");

    } else {

        darkModeButton.textContent = "🌙";

        localStorage.setItem("gradeflowDarkMode", "disabled");
    }
});


/* =====================================================
   GRADEBOOK (Excel-style grid)
===================================================== */

const gbState = { sectionId: null, quarter: "Q1", grade: "all", saveTimer: null, dirty: false };


// Grade level of a section: the saved value, or the number found in its name (e.g. "ICT 12-A" -> G12)
function sectionGrade(section) {

    if (section.grade) {
        return section.grade;
    }

    const match = String(section.name).match(/\b(\d{1,2})\b/);

    return match && Number(match[1]) >= 1 && Number(match[1]) <= 12 ? "G" + Number(match[1]) : "";
}

const CAT_CLASSES = ["gb-cat-ww", "gb-cat-pt", "gb-cat-qa"];


function colLetter(index) {

    let letter = "";
    index += 1;

    while (index > 0) {
        const mod = (index - 1) % 26;
        letter = String.fromCharCode(65 + mod) + letter;
        index = Math.floor((index - mod) / 26);
    }

    return letter;
}


function defaultGradebook(sectionId, quarter) {

    return {
        id: `${sectionId}_${quarter}`,
        sectionId,
        quarter,
        passing: 75,
        method: "transmute",
        categories: [
            { id: "ww", name: "Written Work", weight: 25 },
            { id: "pt", name: "Performance Tasks", weight: 50 },
            { id: "qa", name: "Quarterly Assessment", weight: 25 }
        ],
        columns: [
            { id: "C" + Date.now() + "a", name: "Quiz 1", category: "ww", max: 20 },
            { id: "C" + Date.now() + "b", name: "Activity 1", category: "pt", max: 20 },
            { id: "C" + Date.now() + "c", name: "Exam", category: "qa", max: 50 }
        ],
        scores: {},
        results: {},
        calcStale: false
    };
}


function currentGb(create = true) {

    if (!gbState.sectionId) {
        return null;
    }

    const id = `${gbState.sectionId}_${gbState.quarter}`;

    let gb = database.gradebooks.find(g => g.id === id);

    if (!gb && create) {
        gb = defaultGradebook(gbState.sectionId, gbState.quarter);
        database.gradebooks.push(gb);
    }

    return gb || null;
}


function gbStudents() {

    return database.students
        .filter(s => s.sectionId === gbState.sectionId)
        .sort((a, b) =>
            String(a.studentNumber).localeCompare(String(b.studentNumber), undefined, { numeric: true })
        );
}


function canEditGrades() {

    if (!isTeacher()) {
        return false;
    }

    const section = database.sections.find(s => s.id === gbState.sectionId);

    return !!section && section.teacherId === currentUser.id;
}


function setGbStatus(text) {
    document.getElementById("gbStatus").textContent = text;
}


/* ---------- render ---------- */

function renderGradebook() {

    if (!currentUser) {
        return;
    }

    const mine = visibleSections();

    // G1-G12 chips
    document.getElementById("gbGrades").innerHTML =
        `<button class="gb-chip ${gbState.grade === "all" ? "active" : ""}" data-grade="all">All</button>` +
        Array.from({ length: 12 }, (_, i) => {

            const g = "G" + (i + 1);
            const count = mine.filter(s => sectionGrade(s) === g).length;

            return `<button class="gb-chip ${gbState.grade === g ? "active" : ""}" data-grade="${g}"
                ${count ? "" : "disabled"} title="${count ? count + " section(s)" : "No sections"}">${g}</button>`;
        }).join("");

    const sections = gbState.grade === "all"
        ? mine
        : mine.filter(s => sectionGrade(s) === gbState.grade);

    const select = document.getElementById("gbSection");

    if (!sections.some(s => s.id === gbState.sectionId)) {
        gbState.sectionId = sections.length ? sections[0].id : null;
    }

    select.innerHTML = sections.map(s =>
        `<option value="${esc(s.id)}" ${s.id === gbState.sectionId ? "selected" : ""}>${esc(s.name)}</option>`
    ).join("");

    document.getElementById("gbQuarter").value = gbState.quarter;

    const editable = canEditGrades();

    ["gbAddColumn", "gbWeights", "gbCalculate", "gbClearScores", "gbSave"].forEach(id => {
        document.getElementById(id).disabled = !editable;
    });

    document.getElementById("gbExport").disabled = !gbState.sectionId;

    renderGradebookGrid();
}


function renderGradebookGrid() {

    const grid = document.getElementById("gbGrid");

    if (!gbState.sectionId) {

        grid.innerHTML = `<tbody><tr><td class="gb-empty">No sections found here. Pick another grade level, or ask an administrator to assign you to a section.</td></tr></tbody>`;
        document.getElementById("gbLegend").textContent = "";
        return;
    }

    const gb = currentGb();
    const students = gbStudents();
    const editable = canEditGrades();

    const cols = gb.columns;
    const cats = gb.categories;

    const totalCols = 2 + cols.length + cats.length + 3;

    // ----- header -----
    let letters = `<th class="gb-rownum"></th>`;

    for (let i = 0; i < totalCols; i++) {
        letters += `<th>${colLetter(i)}</th>`;
    }

    let names = `
        <th class="gb-rownum"></th>
        <th class="gb-num gb-sticky-num">Student No.</th>
        <th class="gb-name">Name</th>
    `;

    let meta = `<th class="gb-rownum"></th><th></th><th class="gb-name"></th>`;

    cols.forEach(col => {

        const catIndex = cats.findIndex(c => c.id === col.category);
        const catName = catIndex >= 0 ? cats[catIndex].name : "—";
        const catClass = CAT_CLASSES[catIndex] || "";

        const actions = editable ? `
            <span class="gb-head-actions">
                <button data-action="edit-col" data-col="${esc(col.id)}" title="Edit column">✏️</button>
                <button data-action="del-col" data-col="${esc(col.id)}" title="Delete column">🗑️</button>
            </span>` : "";

        names += `<th class="${catClass}">${esc(col.name)}${actions}</th>`;
        meta += `<th class="${catClass}" title="${esc(catName)}">${esc(catName)} · /${col.max}</th>`;
    });

    cats.forEach(cat => {
        names += `<th class="gb-calc">${esc(cat.name)} %</th>`;
        meta += `<th>PS · ${cat.weight}%</th>`;
    });

    names += `<th class="gb-calc">Initial Grade</th><th class="gb-calc">Final Grade</th><th class="gb-calc">Remarks</th>`;
    meta += `<th>weighted</th><th>${gb.method === "transmute" ? "transmuted" : "rounded"}</th><th>pass ≥ ${gb.passing}</th>`;

    // ----- body -----
    let body = "";

    if (!students.length) {
        body = `<tr><td class="gb-rownum"></td><td colspan="${totalCols}" class="gb-empty">This section has no students yet.</td></tr>`;
    }

    students.forEach((student, r) => {

        const result = (gb.results || {})[student.id];
        const scores = gb.scores[student.id] || {};

        let row = `
            <td class="gb-rownum">${r + 1}</td>
            <td class="gb-num gb-sticky-num">${esc(student.studentNumber)}</td>
            <td class="gb-name">${esc(student.name)}</td>
        `;

        cols.forEach((col, c) => {

            const value = scores[col.id];
            const over = typeof value === "number" && value > col.max;

            row += `
                <td data-r="${r}" data-c="${c}" class="${over ? "gb-over" : ""}">
                    <input class="gb-cell" inputmode="decimal" autocomplete="off"
                        data-r="${r}" data-c="${c}"
                        data-student="${esc(student.id)}" data-col="${esc(col.id)}"
                        value="${value === undefined ? "" : value}"
                        ${editable ? "" : "readonly"}>
                </td>`;
        });

        cats.forEach(cat => {

            const ps = result && result.ps ? result.ps[cat.id] : null;

            row += `<td class="gb-calc">${typeof ps === "number" ? ps.toFixed(2) : ""}</td>`;
        });

        const has = result && typeof result.initial === "number";
        const passed = has && result.final >= gb.passing;

        row += `
            <td class="gb-calc">${has ? result.initial.toFixed(2) : ""}</td>
            <td class="gb-calc gb-final">${has ? result.final : ""}</td>
            <td class="gb-calc ${has ? (passed ? "gb-pass" : "gb-fail") : ""}">${has ? (passed ? "Passed" : "Failed") : ""}</td>
        `;

        body += `<tr>${row}</tr>`;
    });

    grid.innerHTML = `
        <thead>
            <tr class="gb-letters">${letters}</tr>
            <tr class="gb-names">${names}</tr>
            <tr class="gb-meta">${meta}</tr>
        </thead>
        <tbody>${body}</tbody>
    `;

    const weightSum = cats.reduce((s, c) => s + Number(c.weight || 0), 0);

    document.getElementById("gbLegend").textContent =
        (editable ? "Click a cell and type scores · Enter/↑/↓ to move · paste from Excel supported · " : "View only · ") +
        `Weights total ${weightSum}% · Blank scores are skipped (not counted as zero). ` +
        (gb.calcStale ? "⚠ Scores changed — press Calculate Grades to refresh." : "");

    document.getElementById("gbCellName").textContent = "—";
    document.getElementById("gbCellInfo").textContent = "Select a cell. Tip: you can paste from Excel.";
}


/* ---------- editing ---------- */

function markDirty() {

    const gb = currentGb();

    gb.calcStale = true;
    gbState.dirty = true;

    setGbStatus("Unsaved changes…");

    clearTimeout(gbState.saveTimer);

    gbState.saveTimer = setTimeout(saveGradebook, 1200);
}


function setScore(studentId, colId, raw) {

    const gb = currentGb();
    const text = String(raw).trim().replace(",", ".");

    if (text === "") {

        if (gb.scores[studentId]) {
            delete gb.scores[studentId][colId];
        }

    } else {

        const number = Number(text);

        if (Number.isNaN(number) || number < 0) {
            return false;
        }

        gb.scores[studentId] = gb.scores[studentId] || {};
        gb.scores[studentId][colId] = number;
    }

    markDirty();

    return true;
}


function focusCell(r, c) {

    const input = document.querySelector(`#gbGrid input.gb-cell[data-r="${r}"][data-c="${c}"]`);

    if (input) {
        input.focus();
        input.select();
    }
}


function selectCell(input) {

    document.querySelectorAll("#gbGrid td.gb-sel").forEach(td => td.classList.remove("gb-sel"));

    const td = input.closest("td");
    td.classList.add("gb-sel");

    const gb = currentGb();
    const col = gb.columns[Number(input.dataset.c)];
    const student = database.students.find(s => s.id === input.dataset.student);

    document.getElementById("gbCellName").textContent =
        colLetter(Number(input.dataset.c) + 2) + (Number(input.dataset.r) + 1);

    const cat = gb.categories.find(c => c.id === col.category);

    document.getElementById("gbCellInfo").textContent =
        `${student ? student.name : ""} — ${col.name} (${cat ? cat.name : ""}, max ${col.max})`;
}


const gbGridEl = document.getElementById("gbGrid");

gbGridEl.addEventListener("focusin", e => {

    if (e.target.classList.contains("gb-cell")) {
        selectCell(e.target);
        e.target.select();
    }
});

gbGridEl.addEventListener("input", e => {

    const input = e.target;

    if (!input.classList.contains("gb-cell") || input.readOnly) {
        return;
    }

    const ok = setScore(input.dataset.student, input.dataset.col, input.value);

    input.style.background = ok ? "" : "#fecaca";

    if (ok) {

        const gb = currentGb();
        const col = gb.columns.find(c => c.id === input.dataset.col);
        const value = Number(String(input.value).replace(",", "."));

        input.closest("td").classList.toggle(
            "gb-over",
            input.value.trim() !== "" && value > col.max
        );
    }
});

gbGridEl.addEventListener("focusout", e => {

    const input = e.target;

    if (!input.classList.contains("gb-cell")) {
        return;
    }

    // restore the stored value if the typed text was invalid
    const stored = (currentGb().scores[input.dataset.student] || {})[input.dataset.col];

    input.value = stored === undefined ? "" : stored;
    input.style.background = "";
});

gbGridEl.addEventListener("keydown", e => {

    const input = e.target;

    if (!input.classList.contains("gb-cell")) {
        return;
    }

    const r = Number(input.dataset.r);
    const c = Number(input.dataset.c);

    if (e.key === "Enter" || e.key === "ArrowDown") {
        e.preventDefault();
        focusCell(e.shiftKey ? r - 1 : r + 1, c);
    } else if (e.key === "ArrowUp") {
        e.preventDefault();
        focusCell(r - 1, c);
    } else if (e.key === "ArrowLeft" && input.selectionStart === 0) {
        e.preventDefault();
        focusCell(r, c - 1);
    } else if (e.key === "ArrowRight" && input.selectionEnd === input.value.length) {
        e.preventDefault();
        focusCell(r, c + 1);
    } else if (e.key === "Delete" && input.selectionStart === 0 && input.selectionEnd === input.value.length) {
        input.value = "";
        input.dispatchEvent(new Event("input", { bubbles: true }));
    }
});

// Paste a block copied from Excel
gbGridEl.addEventListener("paste", e => {

    const input = e.target;

    if (!input.classList.contains("gb-cell") || input.readOnly) {
        return;
    }

    const text = e.clipboardData.getData("text");

    if (!/[\t\n]/.test(text.trim())) {
        return;
    }

    e.preventDefault();

    const rows = text.replace(/\r/g, "").replace(/\n+$/, "").split("\n").map(line => line.split("\t"));

    const r0 = Number(input.dataset.r);
    const c0 = Number(input.dataset.c);

    rows.forEach((cells, i) => {
        cells.forEach((value, j) => {

            const target = document.querySelector(
                `#gbGrid input.gb-cell[data-r="${r0 + i}"][data-c="${c0 + j}"]`
            );

            if (target) {
                target.value = value.trim();
                target.dispatchEvent(new Event("input", { bubbles: true }));
            }
        });
    });
});

// Column header buttons (edit / delete)
gbGridEl.addEventListener("click", e => {

    const button = e.target.closest("button[data-action]");

    if (!button) {
        return;
    }

    if (button.dataset.action === "edit-col") {
        openColumnModal(button.dataset.col);
    } else if (button.dataset.action === "del-col") {
        deleteColumn(button.dataset.col);
    }
});


/* ---------- toolbar ---------- */

document.getElementById("gbGrades").addEventListener("click", e => {

    const chip = e.target.closest(".gb-chip");

    if (!chip || chip.disabled) {
        return;
    }

    flushGradebookSave();
    gbState.grade = chip.dataset.grade;
    gbState.sectionId = null; // pick the first section of that grade
    renderGradebook();
});

document.getElementById("gbSection").addEventListener("change", function () {

    flushGradebookSave();
    gbState.sectionId = this.value;
    renderGradebook();
});

document.getElementById("gbQuarter").addEventListener("change", function () {

    flushGradebookSave();
    gbState.quarter = this.value;
    renderGradebook();
});

document.getElementById("gbAddColumn").addEventListener("click", () => openColumnModal());
document.getElementById("gbWeights").addEventListener("click", openWeightsModal);
document.getElementById("gbCalculate").addEventListener("click", calculateGrades);
document.getElementById("gbClearScores").addEventListener("click", clearScores);
document.getElementById("gbExport").addEventListener("click", exportGradebook);
document.getElementById("gbSave").addEventListener("click", async () => {
    await saveGradebook();
    showToast("Gradebook saved.");
});


/* ---------- add / edit column ---------- */

function openColumnModal(colId = null) {

    if (!canEditGrades()) {
        return;
    }

    const gb = currentGb();
    const col = colId ? gb.columns.find(c => c.id === colId) : null;

    document.getElementById("modalTitle").textContent = col ? "Edit Column" : "Add Column";

    const options = gb.categories.map(cat => `
        <option value="${esc(cat.id)}" ${col && col.category === cat.id ? "selected" : ""}>
            ${esc(cat.name)} (${cat.weight}%)
        </option>`).join("");

    document.getElementById("modalBody").innerHTML = `

        <div class="form-group">
            <label>Column Name</label>
            <input id="colNameInput" value="${col ? esc(col.name) : ""}" placeholder="Example: Quiz 2">
        </div>

        <div class="form-group">
            <label>Category</label>
            <select id="colCategoryInput">${options}</select>
        </div>

        <div class="form-group">
            <label>Highest Possible Score</label>
            <input id="colMaxInput" type="number" min="1" step="any" value="${col ? col.max : 20}">
        </div>

        ${col ? "" : `
        <div class="form-group">
            <label>How many columns? (auto-numbered)</label>
            <input id="colCountInput" type="number" min="1" max="20" value="1">
        </div>`}

        <div class="modal-actions">
            <button class="primary-btn" onclick="saveColumn(${col ? `'${col.id}'` : ""})">Save</button>
            <button class="primary-btn cancel-btn" onclick="closeModal()">Cancel</button>
        </div>
    `;

    document.getElementById("modal").classList.add("show");
}


async function saveColumn(colId = null) {

    const gb = currentGb();

    const name = document.getElementById("colNameInput").value.trim();
    const category = document.getElementById("colCategoryInput").value;
    const max = Number(document.getElementById("colMaxInput").value);

    if (!name || !category || !(max > 0)) {
        showToast("Enter a name, category and a max score above 0.");
        return;
    }

    if (colId) {

        const col = gb.columns.find(c => c.id === colId);

        col.name = name;
        col.category = category;
        col.max = max;

    } else {

        const countInput = document.getElementById("colCountInput");
        const count = Math.min(20, Math.max(1, parseInt(countInput ? countInput.value : "1", 10) || 1));

        for (let i = 1; i <= count; i++) {

            gb.columns.push({
                id: "C" + Date.now() + "_" + i,
                name: count > 1 ? `${name} ${i}` : name,
                category,
                max
            });
        }
    }

    gb.calcStale = true;

    closeModal();
    await saveGradebook();
    renderGradebookGrid();
    renderDashboard();

    showToast(colId ? "Column updated." : "Column added.");
}


async function deleteColumn(colId) {

    if (!canEditGrades()) {
        return;
    }

    const gb = currentGb();
    const col = gb.columns.find(c => c.id === colId);

    if (!col || !confirm(`Delete column "${col.name}" and all its scores?`)) {
        return;
    }

    gb.columns = gb.columns.filter(c => c.id !== colId);

    Object.values(gb.scores).forEach(row => delete row[colId]);

    gb.calcStale = true;

    await saveGradebook();
    renderGradebookGrid();
    renderDashboard();

    showToast("Column deleted.");
}


/* ---------- weights / settings ---------- */

function openWeightsModal() {

    if (!canEditGrades()) {
        return;
    }

    const gb = currentGb();

    document.getElementById("modalTitle").textContent = "Grading Weights & Settings";

    const rows = gb.categories.map((cat, i) => `
        <div class="gb-weight-row">
            <input id="wName${i}" value="${esc(cat.name)}" style="flex:2">
            <input id="wVal${i}" type="number" min="0" max="100" step="any" value="${cat.weight}" style="flex:1" oninput="updateWeightTotal()">
            <span>%</span>
        </div>`).join("");

    document.getElementById("modalBody").innerHTML = `

        <label>Categories and weights</label>
        ${rows}
        <div class="gb-weight-total" id="gbWeightTotal"></div>

        <div class="form-group" style="margin-top:14px">
            <label>Final grade method</label>
            <select id="wMethod">
                <option value="transmute" ${gb.method === "transmute" ? "selected" : ""}>Transmuted (DepEd: 60 → 75, 100 → 100)</option>
                <option value="plain" ${gb.method === "plain" ? "selected" : ""}>Plain percentage (rounded)</option>
            </select>
        </div>

        <div class="form-group">
            <label>Passing grade</label>
            <input id="wPassing" type="number" min="1" max="100" value="${gb.passing}">
        </div>

        <div class="modal-actions">
            <button class="primary-btn" onclick="saveWeights()">Save</button>
            <button class="primary-btn cancel-btn" onclick="closeModal()">Cancel</button>
        </div>
    `;

    updateWeightTotal();

    document.getElementById("modal").classList.add("show");
}


function updateWeightTotal() {

    const gb = currentGb();

    const total = gb.categories.reduce(
        (sum, _cat, i) => sum + Number(document.getElementById("wVal" + i).value || 0), 0
    );

    const el = document.getElementById("gbWeightTotal");

    el.textContent = `Total: ${total}%` + (total === 100 ? " ✓" : " (should be 100%)");
    el.style.color = total === 100 ? "#15803d" : "#dc2626";
}


async function saveWeights() {

    const gb = currentGb();

    const updated = gb.categories.map((cat, i) => ({
        id: cat.id,
        name: document.getElementById("wName" + i).value.trim() || cat.name,
        weight: Number(document.getElementById("wVal" + i).value || 0)
    }));

    const total = updated.reduce((sum, c) => sum + c.weight, 0);

    if (total !== 100) {
        showToast("Weights must add up to 100%.");
        return;
    }

    gb.categories = updated;
    gb.method = document.getElementById("wMethod").value;
    gb.passing = Number(document.getElementById("wPassing").value) || 75;
    gb.calcStale = true;

    closeModal();
    await saveGradebook();
    renderGradebookGrid();

    showToast("Settings saved. Press Calculate Grades to refresh.");
}


/* ---------- calculate ---------- */

// DepEd transmutation: initial grade 0-100 -> 60-100 (60 -> 75)
function transmute(initial) {

    if (initial >= 60) {
        return Math.min(100, 75 + Math.floor((initial - 60) * 0.625 + 1e-9));
    }

    return 60 + Math.floor(initial / 4 + 1e-9);
}


function calculateGrades() {

    if (!canEditGrades()) {
        showToast("You do not have permission.");
        return;
    }

    const gb = currentGb();
    const students = gbStudents();

    if (!gb.columns.length) {
        showToast("Add at least one column first.");
        return;
    }

    gb.results = {};

    let graded = 0;

    students.forEach(student => {

        const scores = gb.scores[student.id] || {};
        const ps = {};

        let weightedSum = 0;
        let weightUsed = 0;

        gb.categories.forEach(cat => {

            let got = 0;
            let max = 0;

            gb.columns
                .filter(col => col.category === cat.id)
                .forEach(col => {

                    const value = scores[col.id];

                    if (typeof value === "number") {
                        got += value;
                        max += col.max;
                    }
                });

            if (max > 0) {

                ps[cat.id] = (got / max) * 100;
                weightedSum += ps[cat.id] * cat.weight / 100;
                weightUsed += cat.weight;

            } else {

                ps[cat.id] = null;
            }
        });

        if (weightUsed === 0) {
            return; // nothing graded yet for this student
        }

        // categories with no scores yet are left out and the rest rescaled
        const initial = Math.round((weightedSum / weightUsed) * 100 * 100) / 100;

        gb.results[student.id] = {
            ps,
            initial: Math.min(100, initial),
            final: gb.method === "transmute"
                ? transmute(Math.min(100, initial))
                : Math.round(Math.min(100, initial))
        };

        graded++;
    });

    gb.calcStale = false;

    renderGradebookGrid();
    renderDashboard();

    saveGradebook();

    showToast(`Grades calculated for ${graded} of ${students.length} students.`);
}


async function clearScores() {

    if (!canEditGrades()) {
        return;
    }

    if (!confirm("Clear ALL scores and computed grades in this section and quarter?")) {
        return;
    }

    const gb = currentGb();

    gb.scores = {};
    gb.results = {};
    gb.calcStale = false;

    await saveGradebook();
    renderGradebookGrid();
    renderDashboard();

    showToast("Scores cleared.");
}


/* ---------- save / export ---------- */

async function saveGradebook() {

    clearTimeout(gbState.saveTimer);

    if (!currentGb(false)) {
        return;
    }

    try {

        localStorage.setItem(STORAGE_KEY, JSON.stringify(database));

        gbState.dirty = false;

        setGbStatus("Saved ✓ " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));

    } catch (error) {

        console.error("Failed to save gradebook:", error);
        setGbStatus("Save failed");
        showToast("Failed to save gradebook in this browser.");
    }
}


function flushGradebookSave() {

    if (gbState.dirty) {
        saveGradebook();
    }
}


function exportGradebook() {

    const gb = currentGb();
    const students = gbStudents();
    const section = database.sections.find(s => s.id === gbState.sectionId);

    const csvCell = value => `"${String(value ?? "").replace(/"/g, '""')}"`;

    const header = [
        "Student No.", "Name",
        ...gb.columns.map(c => `${c.name} (/${c.max})`),
        ...gb.categories.map(c => `${c.name} %`),
        "Initial Grade", "Final Grade", "Remarks"
    ];

    const lines = [header.map(csvCell).join(",")];

    students.forEach(student => {

        const scores = gb.scores[student.id] || {};
        const result = (gb.results || {})[student.id];

        lines.push([
            student.studentNumber,
            student.name,
            ...gb.columns.map(c => scores[c.id] ?? ""),
            ...gb.categories.map(c =>
                result && typeof result.ps[c.id] === "number" ? result.ps[c.id].toFixed(2) : ""),
            result ? result.initial.toFixed(2) : "",
            result ? result.final : "",
            result ? (result.final >= gb.passing ? "Passed" : "Failed") : ""
        ].map(csvCell).join(","));
    });

    const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");

    link.href = URL.createObjectURL(blob);
    link.download = `${section ? section.name : "gradebook"} ${gb.quarter}.csv`;
    link.click();

    URL.revokeObjectURL(link.href);
}


window.addEventListener("beforeunload", flushGradebookSave);


/* =====================================================
   RENDER ALL
===================================================== */

function renderAll() {

    if (!currentUser) {
        return;
    }

    renderGradebook();

    renderDashboard();

    renderStudents(document.getElementById("studentSearch").value);

    renderSections(document.getElementById("sectionSearch").value);

    renderAccounts(document.getElementById("accountSearch").value);
}


/* =====================================================
   START THE APP (load saved data + restore session)
===================================================== */

loadDatabase();

(function restoreSession() {

    try {

        const session = JSON.parse(sessionStorage.getItem("gradeflowSession") || "null");

        if (!session) {
            return;
        }

        const account = database.accounts.find(a => a.id === session.id && a.active);

        if (!account) {
            return;
        }

        currentUser = account;

        document.getElementById("loginPage").style.display = "none";
        document.getElementById("app").style.display = "block";

        updateUserInterface();
        renderAll();
        showPage("dashboard");

    } catch (error) {

        console.error("Failed to restore session:", error);
    }
})();