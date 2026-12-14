export type Role = "admin" | "registrar" | "teacher" | "student";
export type Profile = {
  id: string;
  full_name: string;
  email: string;
  role: Role;
  is_active: boolean;
};
export type Student = {
  id: string;
  student_number: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  course_id: string | null;
  year_level: number | null;
  student_status: string;
};