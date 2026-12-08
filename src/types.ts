export type UserRole = 'Admin' | 'Guru' | 'Wali Kelas';

export interface AuthUser {
  id: number;
  username: string;
  role: UserRole;
  fullName: string;
  loginAt: string;
}

export interface SchoolSettings {
  id?: number;
  school_name: string;
  principal_name: string;
  nuptk: string;
  npsn: string;
  accreditation: 'A' | 'B' | 'C';
  curriculum: string;
  postal_code: string;
  address: string;
  phone: string;
  logo_data: string;
  apps_script_url: string;
  spreadsheet_url: string;
  vercel_url: string;
  updated_at?: string;
}

export interface Student {
  id: number;
  name: string;
  gender: 'Laki-laki' | 'Perempuan';
  grade: '7' | '8' | '9';
  rombel: 'A' | 'B' | 'C' | 'D';
  class_name: string;
}

export interface Teacher {
  id: number;
  name: string;
  gender: 'Laki-laki' | 'Perempuan';
  subject: string;
}

export interface Subject {
  id: number;
  code: string;
  name: string;
}

export interface TeacherSubjectAssignment {
  id: number;
  teacher_id: number;
  subject_id: number;
  grade: '7' | '8' | '9';
  rombel: 'A' | 'B' | 'C' | 'D';
  class_name: string;
  teacher_name: string;
  teacher_gender: string;
  teacher_subject: string;
  subject_code: string;
  subject_name: string;
}

export interface HomeroomTeacher {
  id: number;
  teacher_id: number;
  grade: '7' | '8' | '9';
  rombel: 'A' | 'B' | 'C' | 'D';
  class_name: string;
  teacher_name: string;
  teacher_gender: string;
  teacher_subject: string;
}

export interface TeachingJournal {
  id: number;
  teacher_id: number | null;
  teacher_name: string;
  date: string;
  class_name: string;
  subject_name: string;
  lesson_hour: string;
  learning_outcome: string;
  learning_objective: string;
  kbm: string;
  reflection_assessment: string;
  absent_students: string;
}

export interface DashboardStats {
  totalStudents: number;
  maleStudents: number;
  femaleStudents: number;
  totalTeachers: number;
  totalSubjects: number;
  totalHomerooms: number;
  totalClassesWithStudents: number;
  classBreakdown: Array<{
    className: string;
    grade: string;
    rombel: string;
    total: number;
    male: number;
    female: number;
  }>;
}

export interface TeacherContext {
  matchedTeacher: Teacher | null;
  isHomeroomTeacher: boolean;
  myHomerooms: Array<{ id: number; class_name: string; teacher_name: string }>;
  allHomerooms: Array<{ id: number; class_name: string; teacher_name: string }>;
  myAssignments: Array<{
    id: number;
    teacher_id: number;
    subject_id: number;
    class_name: string;
    teacher_name: string;
    subject_code: string;
    subject_name: string;
  }>;
  allAssignments: Array<{
    id: number;
    teacher_id: number;
    subject_id: number;
    class_name: string;
    teacher_name: string;
    subject_code: string;
    subject_name: string;
  }>;
}

export interface GradeSheetRow {
  student_id: number;
  student_name: string;
  student_gender: string;
  sumatif_scores: Array<number | null>;
  sts: number | null;
  sas: number | null;
  sisipan_score: number | null;
  sisipan_competency: string;
  final_score: number | null;
  final_competency: string;
}
