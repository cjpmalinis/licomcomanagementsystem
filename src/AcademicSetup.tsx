import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "./supabase";
import type { Role } from "./types";

type Props={role:Role};
export default function AcademicSetupPage({role}:Props){
 const [years,setYears]=useState<any[]>([]),[courses,setCourses]=useState<any[]>([]),[subjects,setSubjects]=useState<any[]>([]),[sections,setSections]=useState<any[]>([]),[teachers,setTeachers]=useState<any[]>([]),[offerings,setOfferings]=useState<any[]>([]);
 const [message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const [year,setYear]=useState({name:"2026-2027",semester:"1st Semester",starts_on:"",ends_on:"",is_current:true});
 const [section,setSection]=useState({course_id:"",year_level:"1",section_code:"A",academic_year_id:""});
 const [offering,setOffering]=useState({subject_id:"",academic_year_id:"",section_id:"",instructor_id:""});
 const canManage=role==="admin"||role==="registrar";
 async function load(){
  const [y,c,s,b,t,o]=await Promise.all([
   supabase.from("academic_years").select("*").order("created_at",{ascending:false}),
   supabase.from("courses").select("*").eq("is_active",true).order("name"),
   supabase.from("subjects").select("*").eq("is_active",true).order("code"),
   supabase.from("sections").select("*,courses(name),academic_years(name,semester)").order("created_at",{ascending:false}),
   supabase.from("profiles").select("id,full_name,email").eq("role","teacher").eq("is_active",true).order("full_name"),
   supabase.from("subject_offerings").select("*,subjects(code,title),academic_years(name,semester),instructor:profiles!subject_offerings_instructor_id_fkey(full_name),sections(section_code,year_level,courses(name))").order("created_at",{ascending:false})
  ]);
  const err=[y.error,c.error,s.error,b.error,t.error,o.error].find(Boolean);
  if(err)setMessage(err.message);
  setYears(y.data||[]);setCourses(c.data||[]);setSubjects(s.data||[]);setSections(b.data||[]);setTeachers(t.data||[]);setOfferings(o.data||[]);
 }
 useEffect(()=>{load();},[]);
 async function createYear(e:FormEvent){
  e.preventDefault();setBusy(true);setMessage("");
  const {error}=await supabase.from("academic_years").insert({name:year.name,semester:year.semester,starts_on:year.starts_on||null,ends_on:year.ends_on||null,is_current:year.is_current});
  setMessage(error?.message||"Academic year and semester created.");
  if(!error){setYear(v=>({...v,name:"",starts_on:"",ends_on:""}));await load();}setBusy(false);
 }
 async function createSection(e:FormEvent){
  e.preventDefault();setBusy(true);setMessage("");
  const {error}=await supabase.from("sections").insert({course_id:section.course_id,year_level:Number(section.year_level),section_code:section.section_code.toUpperCase(),academic_year_id:section.academic_year_id});
  setMessage(error?.message||"Block / section created.");
  if(!error){setSection(v=>({...v,section_code:""}));await load();}setBusy(false);
 }
 async function createOffering(e:FormEvent){
  e.preventDefault();setBusy(true);setMessage("");
  const chosen=sections.find(x=>x.id===offering.section_id);
  if(!chosen){setMessage("Choose a valid block / section.");setBusy(false);return;}
  const sectionCode=`${chosen.courses?.name||"COURSE"} ${chosen.year_level}-${chosen.section_code}`;
  const {error}=await supabase.from("subject_offerings").insert({subject_id:offering.subject_id,academic_year_id:offering.academic_year_id,section_id:chosen.id,section_code:sectionCode,instructor_id:offering.instructor_id||null,is_open:true});
  setMessage(error?.message||"Subject offering created and instructor assigned.");
  if(!error){setOffering(v=>({...v,subject_id:"",section_id:"",instructor_id:""}));await load();}setBusy(false);
 }
 if(!canManage)return <div className="notice"><strong>Registrar access required.</strong></div>;
 return <><div className="page-heading compact"><div><h1>Academic setup</h1><p>Create academic periods, blocks, subject offerings, and instructor assignments.</p></div></div>
 {message&&<div className="notice"><strong>{message}</strong></div>}
 <div className="setup-cards">
  <div className="panel pad"><h2>1. Academic year & semester</h2><p className="panel-sub">Create the period for enrollment and subject offerings.</p>
   <form className="stack-form" onSubmit={createYear}>
    <Field label="Academic year"><input required placeholder="2026-2027" value={year.name} onChange={e=>setYear({...year,name:e.target.value})}/></Field>
    <Field label="Semester"><select value={year.semester} onChange={e=>setYear({...year,semester:e.target.value})}><option>1st Semester</option><option>2nd Semester</option><option>Summer</option></select></Field>
    <div className="form-grid"><Field label="Start date"><input type="date" value={year.starts_on} onChange={e=>setYear({...year,starts_on:e.target.value})}/></Field><Field label="End date"><input type="date" value={year.ends_on} onChange={e=>setYear({...year,ends_on:e.target.value})}/></Field></div>
    <label className="checkline"><input type="checkbox" checked={year.is_current} onChange={e=>setYear({...year,is_current:e.target.checked})}/> Current academic period</label>
    <button className="primary-btn" disabled={busy}>Create academic period</button>
   </form>
   <div className="small-list">{years.map(y=><div key={y.id}><strong>{y.name}</strong><span>{y.semester}{y.is_current?" · Current":""}</span></div>)}</div>
  </div>
  <div className="panel pad"><h2>2. Course blocks / sections</h2><p className="panel-sub">Set up course, year level, and block.</p>
   <form className="stack-form" onSubmit={createSection}>
    <Field label="Course"><select required value={section.course_id} onChange={e=>setSection({...section,course_id:e.target.value})}><option value="">Select course</option>{courses.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
    <div className="form-grid"><Field label="Year level"><select value={section.year_level} onChange={e=>setSection({...section,year_level:e.target.value})}>{[1,2,3,4,5].map(n=><option key={n}>{n}</option>)}</select></Field><Field label="Block"><input required value={section.section_code} onChange={e=>setSection({...section,section_code:e.target.value})} placeholder="A"/></Field></div>
    <Field label="Academic period"><select required value={section.academic_year_id} onChange={e=>setSection({...section,academic_year_id:e.target.value})}><option value="">Select period</option>{years.map(y=><option key={y.id} value={y.id}>{y.name} · {y.semester}</option>)}</select></Field>
    <button className="primary-btn" disabled={busy}>Create block</button>
   </form>
   <div className="small-list">{sections.slice(0,10).map(x=><div key={x.id}><strong>{x.courses?.name} {x.year_level}-{x.section_code}</strong><span>{x.academic_years?.name||"—"}</span></div>)}</div>
  </div>
  <div className="panel pad wide"><h2>3. Subject offerings & instructor assignment</h2><p className="panel-sub">A subject offering connects a subject, semester, block, and instructor.</p>
   <form className="offering-form" onSubmit={createOffering}>
    <Field label="Academic period"><select required value={offering.academic_year_id} onChange={e=>setOffering({...offering,academic_year_id:e.target.value})}><option value="">Select period</option>{years.map(y=><option key={y.id} value={y.id}>{y.name} · {y.semester}</option>)}</select></Field>
    <Field label="Block / section"><select required value={offering.section_id} onChange={e=>setOffering({...offering,section_id:e.target.value})}><option value="">Select block</option>{sections.map(x=><option key={x.id} value={x.id}>{x.courses?.name} {x.year_level}-{x.section_code}</option>)}</select></Field>
    <Field label="Subject"><select required value={offering.subject_id} onChange={e=>setOffering({...offering,subject_id:e.target.value})}><option value="">Select subject</option>{subjects.map(x=><option key={x.id} value={x.id}>{x.code} — {x.title}</option>)}</select></Field>
    <Field label="Instructor"><select value={offering.instructor_id} onChange={e=>setOffering({...offering,instructor_id:e.target.value})}><option value="">Unassigned</option>{teachers.map(x=><option key={x.id} value={x.id}>{x.full_name} ({x.email})</option>)}</select></Field>
    <button className="primary-btn" disabled={busy}>Create subject offering</button>
   </form>
   <div className="table-wrap"><table><thead><tr><th>Subject</th><th>Block</th><th>Period</th><th>Instructor</th></tr></thead><tbody>{offerings.map(x=><tr key={x.id}><td><strong>{x.subjects?.code}</strong> — {x.subjects?.title}</td><td>{x.sections?.courses?.name} {x.sections?.year_level}-{x.sections?.section_code}</td><td>{x.academic_years?.name} · {x.academic_years?.semester}</td><td>{x.instructor?.full_name||"Not assigned"}</td></tr>)}</tbody></table></div>
   {!offerings.length&&<Empty title="No subject offerings yet" text="Create academic periods and blocks first, then assign subjects and instructors."/>}
  </div>
 </div></>;
}
function Field({label,children}:{label:string;children:any}){return <label className="field"><span>{label}</span>{children}</label>}
function Empty({title,text}:{title:string;text:string}){return <div className="empty"><strong>{title}</strong><p>{text}</p></div>}
