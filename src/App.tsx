import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import QRCode from "qrcode";
import {
  Activity, BookOpen, CalendarCheck, ChevronDown, ClipboardList, GraduationCap,
  LayoutDashboard, LogOut, Menu, QrCode, Search, Settings, ShieldCheck, Users, X
} from "lucide-react";
import { isSupabaseConfigured, supabase } from "./supabase";
import type { Profile, Role } from "./types";
import AcademicSetupPage from "./AcademicSetup";

type NavKey = "overview" | "students" | "academic_setup" | "enrollment" | "attendance" | "grades" | "subjects" | "users";
const courseNames = ["BSED MATH", "BSED SOCIAL STUDIES", "BSED VALUES EDUCATION", "BSED ENGLISH", "BSED FILIPINO", "BEED", "BECED", "AB ECONOMICS"];

export default function App() {
  const [session, setSession] = useState<any>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState<NavKey>("overview");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      setSession(data.session);
      if (data.session) await loadProfile(data.session.user.id);
      setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (!next) { setProfile(null); setLoading(false); }
      else { setLoading(true); setTimeout(() => loadProfile(next.user.id).finally(() => setLoading(false)), 0); }
    });
    return () => { alive = false; listener.subscription.unsubscribe(); };
  }, []);

  async function loadProfile(id: string) {
    const { data, error: e } = await supabase.from("profiles").select("*").eq("id", id).single();
    if (e) setError("Your account exists, but its profile is not ready. Ask the system administrator to assign your role.");
    else setProfile(data as Profile);
  }

  if (loading) return <Splash />;
  if (!isSupabaseConfigured) return <SetupScreen />;
  if (!session) return <Login onError={setError} error={error} />;
  if (!profile) return <PendingAccess onLogout={() => supabase.auth.signOut()} error={error} />;

  const nav = navigationFor(profile.role);
  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileOpen ? "open" : ""}`}>
        <div className="brand">
          <div className="brand-mark"><GraduationCap size={25}/></div>
          <div><strong>LCC</strong><span>Academic Management</span></div>
          <button className="icon-btn mobile-close" onClick={() => setMobileOpen(false)}><X/></button>
        </div>
        <div className="campus-label">LIGAO COMMUNITY COLLEGE</div>
        <div className="nav-label">WORKSPACE</div>
        {nav.map(item => <button key={item.key} className={`nav-item ${page === item.key ? "active" : ""}`} onClick={() => { setPage(item.key); setMobileOpen(false); }}>
          <item.icon size={18}/><span>{item.label}</span>
        </button>)}
        <div className="sidebar-bottom">
          <div className="security-note"><ShieldCheck size={16}/><span>Role-based secure access</span></div>
          <button className="nav-item" onClick={() => supabase.auth.signOut()}><LogOut size={18}/><span>Sign out</span></button>
        </div>
      </aside>
      {mobileOpen && <div className="scrim" onClick={() => setMobileOpen(false)}/>}
      <main className="main-area">
        <header className="topbar">
          <button className="icon-btn mobile-menu" onClick={() => setMobileOpen(true)}><Menu/></button>
          <div className="crumb">Workspace <span>/</span> {nav.find(n => n.key === page)?.label || "Overview"}</div>
          <div className="top-user"><div className="avatar">{initials(profile.full_name)}</div><div><strong>{profile.full_name}</strong><span>{roleLabel(profile.role)}</span></div><ChevronDown size={15}/></div>
        </header>
        <section className="content">
          {page === "overview" && <Dashboard profile={profile} onNavigate={setPage}/>}
          {page === "students" && <StudentsPage role={profile.role}/>}
          {page === "academic_setup" && <AcademicSetupPage role={profile.role}/>}
          {page === "enrollment" && <EnrollmentPage role={profile.role}/>}
          {page === "attendance" && <AttendancePage role={profile.role} profile={profile}/>}
          {page === "grades" && <GradesPage role={profile.role}/>}
          {page === "subjects" && <SubjectsPage role={profile.role}/>}
          {page === "users" && <UsersPage role={profile.role}/>}
        </section>
        <footer className="footer">© {new Date().getFullYear()} Ligao Community College · Student and Academic Management System</footer>
      </main>
    </div>
  );
}

function navigationFor(role: Role) {
  const common = [{ key: "overview" as NavKey, label: "Overview", icon: LayoutDashboard }];
  const student = [{ key: "students" as NavKey, label: "Student records", icon: Users }];
  const academics = [
    { key: "enrollment" as NavKey, label: "Enrollment", icon: ClipboardList },
    { key: "subjects" as NavKey, label: "Subjects & classes", icon: BookOpen },
    { key: "attendance" as NavKey, label: "Attendance", icon: CalendarCheck },
    { key: "grades" as NavKey, label: "Academic records", icon: GraduationCap }
  ];
  const setup = [{ key: "academic_setup" as NavKey, label: "Academic setup", icon: Settings }];
  if (role === "admin") return [...common, ...student, ...setup, ...academics, { key: "users" as NavKey, label: "User accounts", icon: ShieldCheck }];
  if (role === "registrar") return [...common, ...student, ...setup, ...academics, { key: "users" as NavKey, label: "Teacher accounts", icon: ShieldCheck }];
  if (role === "teacher") return [...common, ...academics.filter(x => ["attendance", "grades", "subjects"].includes(x.key))];
  return [...common, ...academics.filter(x => ["attendance", "grades", "subjects"].includes(x.key))];
}

function Dashboard({ profile, onNavigate }: { profile: Profile; onNavigate: (p: NavKey) => void }) {
  const [stats, setStats] = useState({ students: 0, teachers: 0, courses: 8, subjects: 0, attendance: "—" });
  const [recent, setRecent] = useState<any[]>([]);
  useEffect(() => {
    async function load() {
      const [s, t, sub, a] = await Promise.all([
        supabase.from("students").select("id", { count: "exact", head: true }),
        supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "teacher"),
        supabase.from("subjects").select("id", { count: "exact", head: true }),
        supabase.from("attendance").select("status").gte("attendance_date", new Date().toISOString().slice(0,10))
      ]);
      const rows = a.data || [];
      const present = rows.filter((r: any) => r.status === "present" || r.status === "late").length;
      setStats({ students: s.count || 0, teachers: t.count || 0, courses: 8, subjects: sub.count || 0, attendance: rows.length ? `${Math.round(present / rows.length * 100)}%` : "—" });
      const { data } = await supabase.from("students").select("student_number,first_name,last_name,student_status,created_at").order("created_at", { ascending: false }).limit(5);
      setRecent(data || []);
    }
    load();
  }, []);
  const isStudent = profile.role === "student";
  return <>
    <div className="page-heading"><div><div className="eyebrow">LIGAO COMMUNITY COLLEGE</div><h1>Good day, {profile.full_name.split(" ")[0]}.</h1><p>Here is your {isStudent ? "academic activity" : "institutional"} overview.</p></div><div className="term-chip"><span className="pulse"/> Academic year setup required</div></div>
    <div className="stats-grid">
      {(profile.role === "student" ? [
        { label: "My enrolled subjects", value: "—", icon: BookOpen, tone: "blue" },
        { label: "Attendance rate", value: "—", icon: CalendarCheck, tone: "green" },
        { label: "Current average", value: "—", icon: Activity, tone: "purple" }
      ] : [
        { label: "Registered students", value: stats.students.toLocaleString(), icon: Users, tone: "blue" },
        { label: "Teaching personnel", value: stats.teachers.toLocaleString(), icon: GraduationCap, tone: "green" },
        { label: "Subject catalog", value: stats.subjects.toLocaleString(), icon: BookOpen, tone: "purple" },
        { label: "Today's attendance", value: stats.attendance, icon: CalendarCheck, tone: "orange" }
      ]).map(s => <div className="stat-card" key={s.label}><div className={`stat-icon ${s.tone}`}><s.icon size={20}/></div><div className="stat-label">{s.label}</div><div className="stat-value">{s.value}</div><div className="stat-foot">Live data from Supabase</div></div>)}
    </div>
    <div className="section-heading"><div><h2>Quick actions</h2><p>Go directly to the tasks available to your role.</p></div></div>
    <div className="quick-grid">
      {quickActions(profile.role).map(a => <button className="quick-card" key={a.key} onClick={() => onNavigate(a.key)}><div className="quick-icon"><a.icon size={20}/></div><div><strong>{a.title}</strong><span>{a.desc}</span></div><span className="arrow">↗</span></button>)}
    </div>
    {profile.role === "admin" || profile.role === "registrar" ? <div className="panel recent-panel"><div className="panel-head"><div><h2>Recently added students</h2><p>Latest student records</p></div><button className="text-btn" onClick={() => onNavigate("students")}>View all →</button></div>
      {recent.length ? <div className="table-wrap"><table><thead><tr><th>Student</th><th>Student number</th><th>Status</th></tr></thead><tbody>{recent.map((r,i)=><tr key={i}><td><strong>{r.first_name} {r.last_name}</strong></td><td>{r.student_number}</td><td><span className="status-pill">{r.student_status}</span></td></tr>)}</tbody></table></div> : <Empty title="No student records yet" text="Once the registrar adds students, the latest records will appear here."/>}
    </div> : <div className="notice"><ShieldCheck size={20}/><div><strong>Your access is protected</strong><p>You can only view and manage records permitted for your account role.</p></div></div>}
  </>;
}

function StudentsPage({ role }: { role: Role }) {
  const [rows,setRows]=useState<any[]>([]); const [search,setSearch]=useState(""); const [busy,setBusy]=useState(true); const [show,setShow]=useState(false); const [courses,setCourses]=useState<any[]>([]);
  const [form,setForm]=useState({student_number:"",first_name:"",middle_name:"",last_name:"",course_id:"",year_level:"1",student_status:"regular"});
  const canEdit = role === "admin" || role === "registrar";
  async function load(){setBusy(true); const {data}=await supabase.from("students").select("*,courses(name)").order("last_name");setRows(data||[]);setBusy(false);}
  useEffect(()=>{load();supabase.from("courses").select("*").order("name").then(({data})=>setCourses(data||[]));},[]);
  const filtered=rows.filter(r=>`${r.student_number} ${r.first_name} ${r.last_name}`.toLowerCase().includes(search.toLowerCase()));
  async function save(e:FormEvent){e.preventDefault(); const {error}=await supabase.from("students").insert({...form,year_level:Number(form.year_level),middle_name:form.middle_name||null,course_id:form.course_id||null}); if(error)alert(error.message);else{setShow(false);setForm({student_number:"",first_name:"",middle_name:"",last_name:"",course_id:"",year_level:"1",student_status:"regular"});load();}}
  return <><PageTitle title="Student records" subtitle="Maintain student profiles, program information, and academic standing." action={canEdit?<button className="primary-btn" onClick={()=>setShow(true)}>＋ Add student</button>:undefined}/>
    <div className="toolbar"><div className="searchbox"><Search size={17}/><input placeholder="Search name or student number..." value={search} onChange={e=>setSearch(e.target.value)}/></div><span className="muted">{filtered.length} records</span></div>
    <div className="panel"><div className="table-wrap"><table><thead><tr><th>Student</th><th>Student number</th><th>Course</th><th>Year</th><th>Standing</th></tr></thead><tbody>{busy?<tr><td colSpan={5}>Loading student records…</td></tr>:filtered.map(r=><tr key={r.id}><td><div className="person-cell"><div className="mini-avatar">{initials(`${r.first_name} ${r.last_name}`)}</div><strong>{r.last_name}, {r.first_name} {r.middle_name||""}</strong></div></td><td>{r.student_number}</td><td>{r.courses?.name||"—"}</td><td>{r.year_level||"—"}</td><td><span className={`status-pill ${r.student_status==="irregular"?"warning":""}`}>{r.student_status}</span></td></tr>)}</tbody></table></div>{!busy&&!filtered.length&&<Empty title="No matching students" text="Try a different search or add a student record."/>}</div>
    {show&&<Modal title="Add student" close={()=>setShow(false)}><form onSubmit={save} className="form-grid"><Field label="Student number"><input required value={form.student_number} onChange={e=>setForm({...form,student_number:e.target.value})}/></Field><Field label="First name"><input required value={form.first_name} onChange={e=>setForm({...form,first_name:e.target.value})}/></Field><Field label="Middle name"><input value={form.middle_name} onChange={e=>setForm({...form,middle_name:e.target.value})}/></Field><Field label="Last name"><input required value={form.last_name} onChange={e=>setForm({...form,last_name:e.target.value})}/></Field><Field label="Course"><select value={form.course_id} onChange={e=>setForm({...form,course_id:e.target.value})}><option value="">Select course</option>{courses.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field><Field label="Year level"><select value={form.year_level} onChange={e=>setForm({...form,year_level:e.target.value})}>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n}</option>)}</select></Field><Field label="Student standing"><select value={form.student_status} onChange={e=>setForm({...form,student_status:e.target.value})}><option value="regular">Regular</option><option value="irregular">Irregular</option><option value="transferred">Transferred</option><option value="graduated">Graduated</option><option value="dropped">Dropped</option></select></Field><div className="form-actions"><button className="secondary-btn" type="button" onClick={()=>setShow(false)}>Cancel</button><button className="primary-btn">Save student</button></div></form></Modal>}
  </>;
}

function EnrollmentPage({role}:{role:Role}) {
  const [students,setStudents]=useState<any[]>([]); const [offerings,setOfferings]=useState<any[]>([]); const [enrollments,setEnrollments]=useState<any[]>([]);
  const [student,setStudent]=useState(""); const [offering,setOffering]=useState(""); const [loading,setLoading]=useState(true);
  const canEdit=role==="admin"||role==="registrar";
  async function load(){setLoading(true);const [s,o,e]=await Promise.all([supabase.from("students").select("id,student_number,first_name,last_name").order("last_name"),supabase.from("subject_offerings").select("id,section_code,academic_year_id,subjects(code,title),academic_years(name,semester)").eq("is_open",true),supabase.from("enrollments").select("id,student_id,students(student_number,first_name,last_name),status,created_at").order("created_at",{ascending:false}).limit(30)]);setStudents(s.data||[]);setOfferings(o.data||[]);setEnrollments(e.data||[]);setLoading(false);}
  useEffect(()=>{load();},[]);
  async function enroll(e:FormEvent){e.preventDefault();if(!student||!offering)return;const selected=offerings.find(o=>o.id===offering);if(!selected?.academic_year_id){alert("This subject offering is missing its academic year. Ask the registrar to correct the offering.");return;}let enrollment:any=null;const existing=await supabase.from("enrollments").select("id").eq("student_id",student).eq("academic_year_id",selected.academic_year_id).maybeSingle();if(existing.error){alert(existing.error.message);return;}enrollment=existing.data;if(!enrollment){const created=await supabase.from("enrollments").insert({student_id:student,academic_year_id:selected.academic_year_id,status:"enrolled"}).select().single();if(created.error){alert(created.error.message);return;}enrollment=created.data;}const {error:ee}=await supabase.from("enrollment_subjects").insert({enrollment_id:enrollment.id,subject_offering_id:offering});if(ee)alert(ee.message);else{setStudent("");setOffering("");load();}}
  return <><PageTitle title="Enrollment" subtitle="Enroll students and assign subjects according to their curriculum and academic load."/><div className="two-col"><div className="panel pad"><h2>Subject enrollment</h2><p className="panel-sub">For irregular students, select each subject offering individually. Repeat to add additional subjects.</p>{canEdit?<form onSubmit={enroll} className="stack-form"><Field label="Student"><select required value={student} onChange={e=>setStudent(e.target.value)}><option value="">Choose student</option>{students.map(s=><option key={s.id} value={s.id}>{s.student_number} — {s.last_name}, {s.first_name}</option>)}</select></Field><Field label="Subject offering / block"><select required value={offering} onChange={e=>setOffering(e.target.value)}><option value="">Choose subject offering</option>{offerings.map(o=><option key={o.id} value={o.id}>{o.subjects?.code} · {o.subjects?.title} — {o.section_code}</option>)}</select></Field><button className="primary-btn">Add subject to enrollment</button></form>:<Empty title="Registrar access required" text="Only the registrar or administrator can create enrollment records."/>}</div><div className="panel pad"><h2>Enrollment workflow</h2><div className="workflow"><div><b>1</b><span><strong>Student profile</strong><small>Confirm course, year level, and regular/irregular status.</small></span></div><div><b>2</b><span><strong>Subject offering</strong><small>Choose the subject, block, instructor, and semester offering.</small></span></div><div><b>3</b><span><strong>Verify academic load</strong><small>Check prerequisites and conflicts before finalizing.</small></span></div><div><b>4</b><span><strong>Publish class lists</strong><small>Teachers see enrolled students in their assigned classes.</small></span></div></div></div></div><div className="panel recent-panel"><div className="panel-head"><div><h2>Recent enrollment records</h2><p>Latest enrollment activity</p></div></div>{loading?<p className="muted">Loading…</p>:enrollments.length?<div className="table-wrap"><table><thead><tr><th>Student</th><th>Student number</th><th>Status</th><th>Date added</th></tr></thead><tbody>{enrollments.map(e=><tr key={e.id}><td>{e.students?.last_name}, {e.students?.first_name}</td><td>{e.students?.student_number}</td><td><span className="status-pill">{e.status}</span></td><td>{new Date(e.created_at).toLocaleDateString()}</td></tr>)}</tbody></table></div>:<Empty title="No enrollment records" text="Enrollment records will appear here after students are enrolled."/>}</div></>;
}

function AttendancePage({role,profile}:{role:Role;profile:Profile}) {
  const [offerings,setOfferings]=useState<any[]>([]);const [offering,setOffering]=useState("");const [rows,setRows]=useState<any[]>([]);const [qr,setQr]=useState("");const [scan,setScan]=useState("");const [date,setDate]=useState(new Date().toISOString().slice(0,10));const [status,setStatus]=useState("present");
  const canRecord=role==="admin"||role==="registrar"||role==="teacher";
  useEffect(()=>{supabase.from("subject_offerings").select("id,section_code,subjects(code,title)").eq("is_open",true).then(({data})=>setOfferings(data||[]));},[]);
  async function load(){if(!offering)return;const {data}=await supabase.from("attendance").select("*,students(student_number,first_name,last_name)").eq("subject_offering_id",offering).eq("attendance_date",date).order("created_at");setRows(data||[]);}
  useEffect(()=>{load();},[offering,date]);
  async function record(studentNumber:string,method:"manual"|"qr"){const {data:s}=await supabase.from("students").select("id").eq("student_number",studentNumber.trim()).maybeSingle();if(!s){alert("Student number not found.");return;}const {error}=await supabase.from("attendance").upsert({student_id:s.id,subject_offering_id:offering,attendance_date:date,status,method,recorded_by:profile.id},{onConflict:"student_id,subject_offering_id,attendance_date"});if(error)alert(error.message);else{setScan("");load();}}
  async function makeQr(){if(!offering){alert("Select a subject offering first.");return;}const data=await QRCode.toDataURL(JSON.stringify({offering_id:offering,date,token:crypto.randomUUID()}));setQr(data);}
  return <><PageTitle title="Attendance monitoring" subtitle="Record attendance manually or use QR-enabled class check-in."/><div className="panel pad"><div className="filters"><Field label="Subject offering"><select value={offering} onChange={e=>setOffering(e.target.value)}><option value="">Select class</option>{offerings.map(o=><option key={o.id} value={o.id}>{o.subjects?.code} — {o.subjects?.title} ({o.section_code})</option>)}</select></Field><Field label="Attendance date"><input type="date" value={date} onChange={e=>setDate(e.target.value)}/></Field><Field label="Status to record"><select value={status} onChange={e=>setStatus(e.target.value)}><option value="present">Present</option><option value="late">Late</option><option value="absent">Absent</option><option value="excused">Excused</option></select></Field></div>{canRecord&&<div className="attendance-actions"><form className="inline-form" onSubmit={e=>{e.preventDefault();record(scan,"manual");}}><input placeholder="Enter / scan student number" value={scan} onChange={e=>setScan(e.target.value)} required/><button className="primary-btn">Record manually</button></form><button className="secondary-btn" onClick={makeQr}><QrCode size={17}/> Generate class QR</button></div>}{qr&&<div className="qr-area"><img src={qr} alt="Class attendance QR code"/><div><strong>Class check-in QR generated</strong><p>Starter implementation: QR code contains the class and date token. A verified check-in flow with expiring tokens should be enabled before production use.</p></div></div>}</div><div className="panel recent-panel"><div className="panel-head"><div><h2>Attendance register</h2><p>{date} · {rows.length} records</p></div><button className="secondary-btn" onClick={load}>Refresh</button></div>{rows.length?<div className="table-wrap"><table><thead><tr><th>Student</th><th>Student number</th><th>Status</th><th>Method</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{r.students?.last_name}, {r.students?.first_name}</td><td>{r.students?.student_number}</td><td><span className={`status-pill ${r.status==="absent"?"danger":""}`}>{r.status}</span></td><td>{r.method}</td></tr>)}</tbody></table></div>:<Empty title="No attendance records" text="Select a class and date. Attendance records will be shown here."/>}</div></>;
}

function GradesPage({role}:{role:Role}) {
  const [offerings,setOfferings]=useState<any[]>([]);const [offering,setOffering]=useState("");const [rows,setRows]=useState<any[]>([]);const [component,setComponent]=useState("Final grade");const [score,setScore]=useState("");const [student,setStudent]=useState("");
  useEffect(()=>{supabase.from("subject_offerings").select("id,section_code,subjects(code,title)").eq("is_open",true).then(({data})=>setOfferings(data||[]));},[]);
  async function load(){if(!offering)return;const {data}=await supabase.from("grades").select("*,students(student_number,first_name,last_name)").eq("subject_offering_id",offering).order("created_at",{ascending:false});setRows(data||[]);}
  useEffect(()=>{load();},[offering]);
  async function save(e:FormEvent){e.preventDefault();const {error}=await supabase.from("grades").insert({student_id:student,subject_offering_id:offering,component,score:Number(score),recorded_by:(await supabase.auth.getUser()).data.user?.id});if(error)alert(error.message);else{setScore("");load();}}
  const canEdit=role==="admin"||role==="teacher";
  return <><PageTitle title="Academic records" subtitle="Encode assessment results and review student grades by subject offering."/><div className="panel pad"><div className="filters"><Field label="Subject offering"><select value={offering} onChange={e=>setOffering(e.target.value)}><option value="">Select class</option>{offerings.map(o=><option key={o.id} value={o.id}>{o.subjects?.code} — {o.subjects?.title} ({o.section_code})</option>)}</select></Field></div>{canEdit&&<form className="grade-form" onSubmit={save}><Field label="Student ID"><input required placeholder="Paste student UUID" value={student} onChange={e=>setStudent(e.target.value)}/></Field><Field label="Assessment"><select value={component} onChange={e=>setComponent(e.target.value)}>{["Quiz","Assignment","Project","Prelim exam","Midterm exam","Final exam","Final grade"].map(x=><option>{x}</option>)}</select></Field><Field label="Score / grade"><input required type="number" step="0.01" value={score} onChange={e=>setScore(e.target.value)}/></Field><button className="primary-btn">Save grade</button></form>}</div><div className="panel recent-panel"><div className="panel-head"><div><h2>Grade records</h2><p>Assessment and grade entries for the selected class</p></div><button className="secondary-btn" onClick={load}>Refresh</button></div>{rows.length?<div className="table-wrap"><table><thead><tr><th>Student</th><th>Student number</th><th>Assessment</th><th>Score</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{r.students?.last_name}, {r.students?.first_name}</td><td>{r.students?.student_number}</td><td>{r.component}</td><td><strong>{r.score}</strong></td></tr>)}</tbody></table></div>:<Empty title="No grade records" text="Choose a subject offering to view its academic records."/>}</div></>;
}

function SubjectsPage({role}:{role:Role}) {
  const [subjects,setSubjects]=useState<any[]>([]);const [offerings,setOfferings]=useState<any[]>([]);const [courses,setCourses]=useState<any[]>([]);
  const [form,setForm]=useState({code:"",title:"",units:"3"});const [show,setShow]=useState(false);
  async function load(){const [s,o,c]=await Promise.all([supabase.from("subjects").select("*").order("code"),supabase.from("subject_offerings").select("*,subjects(code,title),sections(section_code),instructor:profiles!subject_offerings_instructor_id_fkey(full_name)").order("created_at",{ascending:false}),supabase.from("courses").select("*").order("name")]);setSubjects(s.data||[]);setOfferings(o.data||[]);setCourses(c.data||[]);}
  useEffect(()=>{load();},[]);
  async function save(e:FormEvent){e.preventDefault();const {error}=await supabase.from("subjects").insert({code:form.code.toUpperCase(),title:form.title,units:Number(form.units)});if(error)alert(error.message);else{setShow(false);load();}}
  const canEdit=role==="admin"||role==="registrar";
  return <><PageTitle title="Subjects & classes" subtitle="Manage the subject catalog and review class offerings with assigned instructors." action={canEdit?<button className="primary-btn" onClick={()=>setShow(true)}>＋ Add subject</button>:undefined}/><div className="panel recent-panel"><div className="panel-head"><div><h2>Subject catalog</h2><p>{subjects.length} subjects registered</p></div></div><div className="table-wrap"><table><thead><tr><th>Code</th><th>Subject title</th><th>Units</th></tr></thead><tbody>{subjects.map(s=><tr key={s.id}><td><strong>{s.code}</strong></td><td>{s.title}</td><td>{s.units}</td></tr>)}</tbody></table></div>{!subjects.length&&<Empty title="Subject catalog is empty" text="Add subjects after applying the database setup script."/>}</div><div className="panel recent-panel"><div className="panel-head"><div><h2>Subject offerings</h2><p>Sections, blocks, and instructor assignments</p></div></div>{offerings.length?<div className="table-wrap"><table><thead><tr><th>Subject</th><th>Section</th><th>Instructor</th><th>Availability</th></tr></thead><tbody>{offerings.map(o=><tr key={o.id}><td>{o.subjects?.code} — {o.subjects?.title}</td><td>{o.section_code}</td><td>{o.instructor?.full_name||"Not assigned"}</td><td><span className="status-pill">{o.is_open?"Open":"Closed"}</span></td></tr>)}</tbody></table></div>:<Empty title="No subject offerings yet" text="Registrar must create offerings and assign instructors in the database or future offering-management screen."/>}</div>{show&&<Modal title="Add subject" close={()=>setShow(false)}><form onSubmit={save} className="stack-form"><Field label="Subject code"><input required value={form.code} onChange={e=>setForm({...form,code:e.target.value})}/></Field><Field label="Subject title"><input required value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></Field><Field label="Units"><input type="number" min="0" step=".5" value={form.units} onChange={e=>setForm({...form,units:e.target.value})}/></Field><div className="form-actions"><button type="button" className="secondary-btn" onClick={()=>setShow(false)}>Cancel</button><button className="primary-btn">Save subject</button></div></form></Modal>}</>;
}

function UsersPage({role}:{role:Role}) {
  const [rows,setRows]=useState<any[]>([]);
  const [email,setEmail]=useState("");
  const [name,setName]=useState("");
  const [userRole,setUserRole]=useState<Role>(role === "admin" ? "registrar" : "teacher");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const allowedRoles: Role[] = role === "admin" ? ["registrar","teacher"] : role === "registrar" ? ["teacher"] : [];
  async function load(){
    const query=supabase.from("profiles").select("id,full_name,email,role,is_active,created_at").order("created_at",{ascending:false});
    const {data,error:e}=role === "admin" ? await query.in("role",["registrar","teacher"]) : await query.eq("role","teacher");
    if(e) setError(e.message); else setRows(data||[]);
  }
  useEffect(()=>{load();},[role]);
  async function createAccount(e:FormEvent){
    e.preventDefault(); setBusy(true); setError(""); setMessage("");
    const {data,error:e2}=await supabase.functions.invoke("create-staff-account",{body:{email:email.trim().toLowerCase(),full_name:name.trim(),role:userRole}});
    if(e2){
      let detail=e2.message;
      try { const body=await e2.context?.json(); if(body?.error) detail=body.error; } catch {}
      setError(detail);
    } else if(data?.error) setError(data.error);
    else { setMessage(`Invitation sent to ${email}. The user must open the email invitation to activate their account.`); setEmail(""); setName(""); await load(); }
    setBusy(false);
  }
  return <>
    <PageTitle title="User accounts" subtitle={role === "admin" ? "Create Registrar and Teacher accounts and manage the staff directory." : "Create Teacher accounts and manage the instructor directory."}/>
    <div className="notice"><ShieldCheck size={20}/><div><strong>Role-based account creation</strong><p>{role === "admin" ? "As System Administrator, you can invite Registrars and Teachers." : "As Registrar, you can invite Teachers only. You cannot create or promote another Registrar or Administrator."} Invitations are sent by Supabase Auth. Account roles are assigned securely on the server.</p></div></div>
    <div className="panel pad">
      <h2>Create staff account</h2>
      <p className="panel-sub">Enter the staff member's institutional email address. They will receive an email invitation to set up their account.</p>
      <form onSubmit={createAccount} className="stack-form">
        <div className="form-grid">
          <Field label="Complete name"><input required maxLength={120} value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Juan Dela Cruz"/></Field>
          <Field label="Institutional email"><input required type="email" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@ligao.edu.ph"/></Field>
          <Field label="Account role"><select value={userRole} onChange={e=>setUserRole(e.target.value as Role)}>{allowedRoles.map(r=><option key={r} value={r}>{roleLabel(r)}</option>)}</select></Field>
        </div>
        {error&&<div className="error-box">{error}</div>}{message&&<div className="notice"><ShieldCheck size={18}/><span>{message}</span></div>}
        <div><button className="primary-btn" disabled={busy}>{busy?"Sending invitation…":"＋ Create account and send invitation"}</button></div>
      </form>
    </div>
    <div className="panel recent-panel"><div className="panel-head"><div><h2>{role === "admin" ? "Registrars and Teachers" : "Teachers"}</h2><p>{rows.length} staff profiles listed</p></div><button className="secondary-btn" onClick={load}>Refresh</button></div><div className="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td><strong>{r.full_name}</strong></td><td>{r.email}</td><td>{roleLabel(r.role)}</td><td><span className="status-pill">{r.is_active?"Active":"Inactive"}</span></td></tr>)}</tbody></table></div>{!rows.length&&<Empty title="No staff accounts found" text="New staff accounts will appear here after an invitation has been accepted and their profile is available."/>}</div>
  </>;
}

function Login({error,onError}:{error:string;onError:(s:string)=>void}) {
  const [email,setEmail]=useState("");const [password,setPassword]=useState("");const [busy,setBusy]=useState(false);
  async function submit(e:FormEvent){e.preventDefault();busy||setBusy(true);onError("");const {error:e2}=await supabase.auth.signInWithPassword({email,password});if(e2)onError(e2.message);setBusy(false);}
  return <div className="login-screen"><div className="login-card"><div className="login-brand"><div className="brand-mark large"><GraduationCap size={32}/></div><div className="eyebrow">LIGAO COMMUNITY COLLEGE</div><h1>Academic Management System</h1><p>Sign in to access your academic workspace.</p></div><form onSubmit={submit} className="stack-form"><Field label="Email address"><input type="email" required autoComplete="username" placeholder="you@ligao.edu.ph" value={email} onChange={e=>setEmail(e.target.value)}/></Field><Field label="Password"><input type="password" required autoComplete="current-password" placeholder="Enter your password" value={password} onChange={e=>setPassword(e.target.value)}/></Field>{error&&<div className="error-box">{error}</div>}<button className="primary-btn full" disabled={busy}>{busy?"Signing in…":"Sign in securely"}</button></form><div className="login-foot"><ShieldCheck size={15}/> Protected access for students and personnel</div></div><div className="login-side"><div className="side-content"><div className="eyebrow light">LEARN · LEAD · SERVE</div><h2>One campus.<br/>One connected<br/>academic experience.</h2><p>Student information, enrollment, attendance, and academic records in one secure platform.</p></div><div className="side-bottom">LIGAO COMMUNITY COLLEGE · LIGAO CITY, ALBAY</div></div></div>;
}

function SetupScreen(){return <div className="setup-screen"><div className="setup-card"><div className="brand-mark large"><GraduationCap size={32}/></div><h1>Connect your Supabase project</h1><p>The application frontend is ready. Add your Supabase project URL and anon/publishable key to the local <code>.env</code> file, then run the database setup script.</p><ol><li>Create a Supabase project.</li><li>Copy <code>.env.example</code> to <code>.env</code>.</li><li>Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>.</li><li>Run <code>supabase/schema.sql</code> in the Supabase SQL Editor.</li><li>Run <code>npm install</code> then <code>npm run dev</code>.</li></ol><div className="notice"><ShieldCheck size={18}/><span>Do not put a Supabase service-role key in frontend environment variables.</span></div></div></div>}
function PendingAccess({error,onLogout}:{error:string;onLogout:()=>void}){return <div className="setup-screen"><div className="setup-card"><ShieldCheck size={32}/><h1>Account awaiting access setup</h1><p>{error||"Your account profile has not been configured yet."}</p><p>An administrator must create your profile and assign one of the system roles: admin, registrar, teacher, or student.</p><button className="secondary-btn" onClick={onLogout}>Sign out</button></div></div>}
function Splash(){return <div className="splash"><div className="brand-mark"><GraduationCap size={28}/></div><strong>Ligao Community College</strong><span>Loading academic workspace…</span></div>}
function PageTitle({title,subtitle,action}:{title:string;subtitle:string;action?:any}){return <div className="page-heading compact"><div><h1>{title}</h1><p>{subtitle}</p></div>{action}</div>}
function Field({label,children}:{label:string;children:any}){return <label className="field"><span>{label}</span>{children}</label>}
function Modal({title,close,children}:{title:string;close:()=>void;children:any}){return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close();}}><div className="modal"><div className="modal-head"><h2>{title}</h2><button className="icon-btn" onClick={close}><X/></button></div>{children}</div></div>}
function Empty({title,text}:{title:string;text:string}){return <div className="empty"><div className="empty-icon"><ClipboardList size={22}/></div><strong>{title}</strong><p>{text}</p></div>}
function quickActions(role:Role){const all=[{key:"students" as NavKey,title:"Student records",desc:"Search and maintain profiles",icon:Users,roles:["admin","registrar"]},{key:"enrollment" as NavKey,title:"Manage enrollment",desc:"Assign students to subjects",icon:ClipboardList,roles:["admin","registrar"]},{key:"attendance" as NavKey,title:"Record attendance",desc:"Manual and QR-assisted check-in",icon:CalendarCheck,roles:["admin","registrar","teacher"]},{key:"grades" as NavKey,title:"Encode grades",desc:"Manage academic performance",icon:GraduationCap,roles:["admin","teacher"]},{key:"subjects" as NavKey,title:"View subject classes",desc:"See subjects and instructors",icon:BookOpen,roles:["admin","registrar","teacher","student"]}];return all.filter(a=>a.roles.includes(role));}
function initials(name:string){return name.split(" ").filter(Boolean).slice(0,2).map(x=>x[0]).join("").toUpperCase();}
function roleLabel(role:Role){return ({admin:"System Administrator",registrar:"Registrar",teacher:"Teacher / Instructor",student:"Student"} as Record<Role,string>)[role]||role;}
