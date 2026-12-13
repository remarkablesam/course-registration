const ACADEMIC_KEY = 'meridian-academic-records-v1';
const REQUEST_KEY = 'ebsu-course-registration-v1';
const STUDENT_SESSION_KEY = 'ebsu-registration-student-session-v1';
const ADMIN_SESSION_KEY = 'ebsu-registration-admin-session-v1';
const CURRENT_YEAR = '2026/2027';
const YEARS = ['2026/2027', '2025/2026', '2024/2025'];
const CREDIT_LIMIT = 24;
const DEMO_STUDENT_PASSWORD = 'Student@123';
const DEMO_ADMIN = { email: 'registrar@ebsu.edu.ng', password: 'Registrar@123' };
const FALLBACK_COURSES = [
  { id: 'CSC 301', name: 'Data Structures & Algorithms', department: 'Computer Science', level: 300, credits: 3 },
  { id: 'CSC 305', name: 'Database Management Systems', department: 'Computer Science', level: 300, credits: 3 },
  { id: 'MTH 307', name: 'Numerical Methods', department: 'Computer Science', level: 300, credits: 2 },
  { id: 'GST 301', name: 'Research Methods', department: 'University-wide', level: 300, credits: 2, shared: true },
  { id: 'BUS 201', name: 'Principles of Management', department: 'Business Administration', level: 200, credits: 3 },
  { id: 'ECO 203', name: 'Microeconomic Theory', department: 'Business Administration', level: 200, credits: 3 },
  { id: 'ENG 201', name: 'Academic Writing', department: 'University-wide', level: 200, credits: 2, shared: true },
  { id: 'BIO 204', name: 'Genetics & Evolution', department: 'Biological Sciences', level: 200, credits: 3 },
  { id: 'CSC 432', name: 'Computer Graphics', department: 'Computer Science', level: 400, credits: 3, type: 'Compulsory' },
  { id: 'CSC 414', name: 'Micro Programming', department: 'Computer Science', level: 400, credits: 3, type: 'Elective' },
  { id: 'CSC 442', name: 'Computer Installation & Maintenance', department: 'Computer Science', level: 400, credits: 3, type: 'Compulsory' },
  { id: 'CSC 412', name: 'Advanced Programming', department: 'Computer Science', level: 400, credits: 3, type: 'Compulsory' },
  { id: 'CSC 404', name: 'Human Computer Interaction', department: 'Computer Science', level: 400, credits: 3, type: 'Compulsory' },
  { id: 'CSC 434', name: 'Machine Learning', department: 'Computer Science', level: 400, credits: 3, type: 'Elective' },
  { id: 'CSC 422', name: 'Artificial Intelligence & Robotics', department: 'Computer Science', level: 400, credits: 3, type: 'Compulsory' },
];
const FALLBACK_STUDENTS = [
  { id: 'EBSU/2022/0418', name: 'Chima Nelson', department: 'Computer Science', level: 300 },
  { id: 'EBSU/2022/0392', name: 'Kwame Asante', department: 'Computer Science', level: 300 },
  { id: 'EBSU/2023/1027', name: 'Lina Mensah', department: 'Business Administration', level: 200 },
];

const page = document.body.dataset.page;
let student = null;
let registrationYear = CURRENT_YEAR;
let selectedCourseIds = new Set();
let activeRequest = null;
let pendingRejectId = null;

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function normalizeStudentId(value) {
  const id = String(value || '').trim().toUpperCase();
  const match = id.match(/^(?:STU|EBSU)\/(\d{2}|\d{4})\/(\d+)$/);
  if (!match) return id;
  const year = match[1].length === 2 ? `20${match[1]}` : match[1];
  return `EBSU/${year}/${match[2].padStart(4, '0')}`;
}

function academicData() {
  try {
    const saved = JSON.parse(localStorage.getItem(ACADEMIC_KEY));
    if (saved && Array.isArray(saved.students) && Array.isArray(saved.courses)) {
      return { students: saved.students, courses: saved.courses };
    }
  } catch {}
  return { students: FALLBACK_STUDENTS, courses: FALLBACK_COURSES };
}

function requests() {
  try {
    const saved = JSON.parse(localStorage.getItem(REQUEST_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveRequests(value) {
  localStorage.setItem(REQUEST_KEY, JSON.stringify(value));
}

function getStudentSession() {
  try {
    return JSON.parse(sessionStorage.getItem(STUDENT_SESSION_KEY));
  } catch {
    return null;
  }
}

function levelForYear(account) {
  const recordYear = Number(String(account.term || '').match(/^(\d{4})\//)?.[1]);
  const selectedYear = Number(String(registrationYear).match(/^(\d{4})/)?.[1]);
  if (!recordYear || !selectedYear) return Number(account.level);
  return Math.max(100, Math.min(500, Number(account.level) + (selectedYear - recordYear) * 100));
}

function courseOptionsFor(account) {
  const level = levelForYear(account);
  return academicData().courses.filter((course) => Number(course.level) === level && (course.shared || course.department === account.department));
}

function creditTotal(ids, catalog) {
  return ids.reduce((sum, id) => sum + Number(catalog.find((course) => course.id === id)?.credits || 0), 0);
}

function statusLabel(status) {
  return ({ pending: 'Pending review', approved: 'Approved', rejected: 'Returned for changes' })[status] || 'Pending review';
}

function icons() {
  window.lucide?.createIcons();
}

function showMessage(id, message) {
  const element = document.getElementById(id);
  element.textContent = message;
  element.classList.toggle('visible', Boolean(message));
}

function loginStudent(event) {
  event.preventDefault();
  const id = normalizeStudentId(document.getElementById('studentId').value);
  const password = document.getElementById('studentPassword').value;
  const account = academicData().students.find((entry) => normalizeStudentId(entry.id) === id && (entry.portalPassword || DEMO_STUDENT_PASSWORD) === password);
  if (!account) {
    showMessage('studentMessage', 'Student ID or password is incorrect.');
    return;
  }
  sessionStorage.setItem(STUDENT_SESSION_KEY, JSON.stringify({ studentId: id }));
  window.location.href = './student.html';
}

function initStudentLogin() {
  document.getElementById('studentLoginForm').addEventListener('submit', loginStudent);
}

function currentRegistration() {
  return requests().find((request) => request.studentId === student.id && request.academicYear === registrationYear) || null;
}

function courseMarkup(course, request) {
  const locked = request && request.status !== 'rejected';
  const checked = selectedCourseIds.has(course.id);
  const alreadyApproved = request?.status === 'approved';
  return `<label class="course-item"><input type="checkbox" value="${escapeHtml(course.id)}" ${checked ? 'checked' : ''} ${locked ? 'disabled' : ''} aria-label="Select ${escapeHtml(course.id)} ${escapeHtml(course.name)}"><span class="course-copy"><strong>${escapeHtml(course.name)}</strong><small>${escapeHtml(course.department)} · Level ${course.level === 0 ? 'all' : course.level}${course.shared ? ' · University-wide' : ''}</small></span><span class="credit-badge">${Number(course.credits)} credits</span></label>`;
}

function setRegistrationNotice(request) {
  const notice = document.getElementById('registrationNotice');
  if (!request) {
    notice.className = 'notice hidden';
    notice.textContent = '';
    return;
  }
  if (request.status === 'pending') {
    notice.className = 'notice';
    notice.textContent = 'Your registration is with the registrar for review. You can make changes after it is returned.';
  } else if (request.status === 'approved') {
    notice.className = 'notice approved';
    notice.textContent = `Approved on ${new Date(request.updatedAt).toLocaleDateString()}. Your course registration is confirmed.`;
  } else {
    notice.className = 'notice rejected';
    notice.textContent = `Returned for changes: ${request.feedback || 'Please review your course selection and submit again.'}`;
  }
}

function renderStudentRegistration() {
  const catalog = courseOptionsFor(student);
  const level = levelForYear(student);
  const request = currentRegistration();
  activeRequest = request;
  const total = creditTotal([...selectedCourseIds], catalog);
  document.getElementById('studentWelcome').textContent = `Welcome, ${student.name}. Select courses for ${registrationYear}.`;
  document.getElementById('studentDepartment').textContent = `${student.department} · ${level} level · Choose up to ${CREDIT_LIMIT} credit units.`;
  document.getElementById('courseCount').textContent = `${catalog.length} available courses`;
  document.getElementById('courseList').innerHTML = catalog.map((course) => courseMarkup(course, request)).join('') || '<div class="empty-queue">No courses match your department and academic level.</div>';
  document.getElementById('selectedCount').textContent = String(selectedCourseIds.size);
  document.getElementById('creditTotal').innerHTML = `${total} <small>/ ${CREDIT_LIMIT}</small>`;
  document.getElementById('selectedList').innerHTML = selectedCourseIds.size ? [...selectedCourseIds].map((id) => {
    const course = catalog.find((entry) => entry.id === id);
    return course ? `<div class="selected-course"><span><strong>${escapeHtml(course.id)}</strong> ${escapeHtml(course.name)}</span>${request?.status === 'rejected' || !request ? `<button type="button" data-remove-course="${escapeHtml(course.id)}" aria-label="Remove ${escapeHtml(course.id)}"><i data-lucide="x"></i></button>` : `<span>${course.credits}cr</span>`}</div>` : '';
  }).join('') : '<p class="muted empty-copy">Select courses to build your registration.</p>';
  const state = document.getElementById('registrationState');
  const stateText = document.getElementById('registrationStateText');
  state.className = `summary-state ${request?.status || ''}`;
  stateText.textContent = request ? statusLabel(request.status) : 'Not submitted';
  const submit = document.getElementById('submitRegistration');
  submit.disabled = request?.status === 'pending' || request?.status === 'approved';
  submit.innerHTML = request?.status === 'approved' ? '<i data-lucide="badge-check"></i> Registration approved' : request?.status === 'pending' ? '<i data-lucide="clock-3"></i> Awaiting approval' : request?.status === 'rejected' ? '<i data-lucide="rotate-cw"></i> Resubmit registration' : '<i data-lucide="send"></i> Submit for approval';
  setRegistrationNotice(request);
  icons();
}

function submitRegistration() {
  const catalog = courseOptionsFor(student);
  const ids = [...selectedCourseIds].filter((id) => catalog.some((course) => course.id === id));
  const credits = creditTotal(ids, catalog);
  if (!ids.length) {
    document.getElementById('registrationNotice').className = 'notice';
    document.getElementById('registrationNotice').textContent = 'Select at least one course before submitting.';
    return;
  }
  if (credits > CREDIT_LIMIT) {
    document.getElementById('registrationNotice').className = 'notice';
    document.getElementById('registrationNotice').textContent = `Your selection is ${credits} credits. The limit is ${CREDIT_LIMIT} credits.`;
    return;
  }
  const all = requests();
  const existing = all.find((request) => request.studentId === student.id && request.academicYear === registrationYear);
  if (existing && existing.status !== 'rejected') return;
  const now = new Date().toISOString();
  const updated = {
    id: existing?.id || `CR-${Date.now()}`,
    studentId: student.id,
    studentName: student.name,
    department: student.department,
    level: levelForYear(student),
    academicYear: registrationYear,
    courseIds: ids,
    totalCredits: credits,
    status: 'pending',
    feedback: '',
    submittedAt: now,
    updatedAt: now,
    history: [...(existing?.history || []), { status: 'pending', at: now, by: student.id, note: 'Registration submitted for review.' }],
  };
  saveRequests(existing ? all.map((request) => request.id === existing.id ? updated : request) : [updated, ...all]);
  renderStudentRegistration();
}

function initStudent() {
  const session = getStudentSession();
  if (!session) {
    window.location.replace('./index.html');
    return;
  }
  student = academicData().students.find((entry) => normalizeStudentId(entry.id) === normalizeStudentId(session.studentId));
  if (!student) {
    sessionStorage.removeItem(STUDENT_SESSION_KEY);
    window.location.replace('./index.html');
    return;
  }
  const year = document.getElementById('academicYear');
  year.value = CURRENT_YEAR;
  registrationYear = year.value;
  activeRequest = currentRegistration();
  if (activeRequest) selectedCourseIds = new Set(activeRequest.courseIds);
  renderStudentRegistration();
  year.addEventListener('change', () => {
    registrationYear = year.value;
    activeRequest = currentRegistration();
    selectedCourseIds = new Set(activeRequest?.courseIds || []);
    renderStudentRegistration();
  });
  document.getElementById('courseList').addEventListener('change', (event) => {
    const input = event.target.closest('input[type="checkbox"]');
    if (!input) return;
    if (input.checked) selectedCourseIds.add(input.value);
    else selectedCourseIds.delete(input.value);
    if (creditTotal([...selectedCourseIds], courseOptionsFor(student)) > CREDIT_LIMIT) {
      selectedCourseIds.delete(input.value);
      input.checked = false;
      document.getElementById('registrationNotice').className = 'notice';
      document.getElementById('registrationNotice').textContent = `Course selection cannot exceed ${CREDIT_LIMIT} credits.`;
    }
    renderStudentRegistration();
  });
  document.getElementById('selectedList').addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove-course]');
    if (!button) return;
    selectedCourseIds.delete(button.dataset.removeCourse);
    renderStudentRegistration();
  });
  document.getElementById('submitRegistration').addEventListener('click', submitRegistration);
  document.getElementById('studentSignOut').addEventListener('click', () => { sessionStorage.removeItem(STUDENT_SESSION_KEY); window.location.href = './index.html'; });
  window.addEventListener('storage', (event) => { if (event.key === REQUEST_KEY) renderStudentRegistration(); });
}

function adminSignedIn() {
  return sessionStorage.getItem(ADMIN_SESSION_KEY) === 'true';
}

function initAdmin() {
  const login = document.getElementById('adminLogin');
  const dashboard = document.getElementById('adminDashboard');
  document.getElementById('adminLoginForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const email = document.getElementById('adminEmail').value.trim().toLowerCase();
    const password = document.getElementById('adminPassword').value;
    if (email !== DEMO_ADMIN.email && email !== DEMO_ADMIN.email.replace('@ebsu.edu.ng', '')) {
      showMessage('adminMessage', 'Registrar email is incorrect.');
      return;
    }
    if (password !== DEMO_ADMIN.password) {
      showMessage('adminMessage', 'Registrar password is incorrect.');
      return;
    }
    sessionStorage.setItem(ADMIN_SESSION_KEY, 'true');
    login.classList.add('hidden');
    dashboard.classList.remove('hidden');
    renderAdmin();
  });
  document.getElementById('adminSignOut').addEventListener('click', () => {
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
    dashboard.classList.add('hidden');
    login.classList.remove('hidden');
  });
  document.getElementById('statusFilter').addEventListener('change', renderAdmin);
  document.getElementById('requestList').addEventListener('click', handleAdminAction);
  document.getElementById('rejectForm').addEventListener('submit', submitRejection);
  document.getElementById('cancelReject').addEventListener('click', () => document.getElementById('rejectDialog').close());
  window.addEventListener('storage', (event) => { if (event.key === REQUEST_KEY && adminSignedIn()) renderAdmin(); });
  if (adminSignedIn()) {
    login.classList.add('hidden');
    dashboard.classList.remove('hidden');
    renderAdmin();
  }
}

function renderAdmin() {
  const all = requests();
  document.getElementById('pendingMetric').textContent = String(all.filter((request) => request.status === 'pending').length);
  document.getElementById('approvedMetric').textContent = String(all.filter((request) => request.status === 'approved').length);
  document.getElementById('rejectedMetric').textContent = String(all.filter((request) => request.status === 'rejected').length);
  document.getElementById('totalMetric').textContent = String(all.length);
  const filter = document.getElementById('statusFilter').value;
  const visible = all.filter((request) => filter === 'all' || request.status === filter).sort((a, b) => (a.status === 'pending' ? -1 : 0) - (b.status === 'pending' ? -1 : 0) || new Date(b.submittedAt) - new Date(a.submittedAt));
  const catalog = academicData().courses;
  const list = document.getElementById('requestList');
  if (!visible.length) {
    list.innerHTML = `<div class="empty-queue"><i data-lucide="inbox"></i>${filter === 'all' ? 'No course registrations have been submitted yet.' : `No ${escapeHtml(filter)} registrations.`}</div>`;
    icons();
    return;
  }
  list.innerHTML = visible.map((request) => {
    const courses = request.courseIds.map((id) => catalog.find((course) => course.id === id)).filter(Boolean);
    const status = request.status || 'pending';
    const submitted = new Date(request.submittedAt).toLocaleString();
    const reviewed = request.updatedAt && status !== 'pending' ? `Reviewed ${new Date(request.updatedAt).toLocaleString()}` : 'Awaiting registrar review';
    return `<article class="request-card"><div class="request-top"><div class="request-student"><span class="student-avatar">${escapeHtml(String(request.studentName || 'ST').split(/\s+/).map((part) => part[0] || '').join('').slice(0, 2).toUpperCase())}</span><span class="request-student-copy"><strong>${escapeHtml(request.studentName)}</strong><small>${escapeHtml(request.studentId)} · ${escapeHtml(request.department)} · Level ${Number(request.level)}</small></span></div><span class="status-pill status-${escapeHtml(status)}">${escapeHtml(statusLabel(status))}</span></div><div class="request-meta"><span><i data-lucide="calendar-days"></i> ${escapeHtml(request.academicYear)}</span><span><i data-lucide="book-open-check"></i> ${courses.length} courses</span><span><i data-lucide="layers-3"></i> ${Number(request.totalCredits)} credit units</span></div><div class="request-courses">${courses.map((course) => `<span class="request-course"><strong>${escapeHtml(course.id)}</strong>${escapeHtml(course.name)} · ${Number(course.credits)}cr</span>`).join('') || '<span class="request-course">Course catalogue entry unavailable</span>'}</div>${status === 'rejected' && request.feedback ? `<div class="request-feedback"><strong>Returned with feedback:</strong> ${escapeHtml(request.feedback)}</div>` : ''}<div class="request-footer"><span>Submitted ${escapeHtml(submitted)}</span><span>${escapeHtml(reviewed)}</span></div>${status === 'pending' ? `<div class="request-actions"><button class="button button-quiet" data-action="reject" data-id="${escapeHtml(request.id)}"><i data-lucide="undo-2"></i> Return for changes</button><button class="button button-primary" data-action="approve" data-id="${escapeHtml(request.id)}"><i data-lucide="check"></i> Approve registration</button></div>` : ''}</article>`;
  }).join('');
  icons();
}

function handleAdminAction(event) {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const request = requests().find((entry) => entry.id === button.dataset.id);
  if (!request || request.status !== 'pending') return;
  if (button.dataset.action === 'approve') {
    const all = requests();
    const now = new Date().toISOString();
    const updated = { ...request, status: 'approved', feedback: '', updatedAt: now, history: [...(request.history || []), { status: 'approved', at: now, by: DEMO_ADMIN.email, note: 'Course registration approved.' }] };
    saveRequests(all.map((entry) => entry.id === request.id ? updated : entry));
    renderAdmin();
  }
  if (button.dataset.action === 'reject') {
    pendingRejectId = request.id;
    document.getElementById('rejectStudent').textContent = `${request.studentName} · ${request.studentId} · ${request.academicYear}`;
    document.getElementById('rejectReason').value = '';
    document.getElementById('rejectDialog').showModal();
  }
}

function submitRejection(event) {
  event.preventDefault();
  const feedback = document.getElementById('rejectReason').value.trim();
  if (!pendingRejectId || !feedback) return;
  const all = requests();
  const request = all.find((entry) => entry.id === pendingRejectId);
  if (!request) return;
  const now = new Date().toISOString();
  const updated = { ...request, status: 'rejected', feedback, updatedAt: now, history: [...(request.history || []), { status: 'rejected', at: now, by: DEMO_ADMIN.email, note: feedback }] };
  saveRequests(all.map((entry) => entry.id === pendingRejectId ? updated : entry));
  pendingRejectId = null;
  document.getElementById('rejectDialog').close();
  renderAdmin();
}

window.addEventListener('storage', (event) => { if (event.key === REQUEST_KEY && page === 'student') renderStudentRegistration(); });
if (page === 'student-login') initStudentLogin();
if (page === 'student') initStudent();
if (page === 'admin') initAdmin();
icons();