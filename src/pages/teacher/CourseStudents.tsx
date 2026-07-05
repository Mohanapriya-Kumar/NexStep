// src/pages/teacher/CourseStudents.tsx
import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from '@/lib/firebase';
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2 } from "lucide-react";

interface Student {
  id: string;
  name: string | null;
  email: string | null;
  enrolled_at?: string | null;
}

export default function CourseStudents() {
  const { courseId } = useParams();
  const [students, setStudents] = useState<Student[]>([]);
  const [courseName, setCourseName] = useState<string>("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStudents = async () => {
      try {
        if (!courseId) return;

        // 1️⃣ Get course name
        const { data: course, error: courseErr } = await supabase
          .from("courses")
          .select("title")
          .eq("id", courseId)
          .single();

        if (courseErr) throw courseErr;
        setCourseName(course?.title || "");

        // 2️⃣ Fetch enrolled students
        const { data: enrollments, error: enrErr } = await supabase
          .from("course_enrollments") // 👈 change if your table name differs
          .select("student_id, created_at")
          .eq("course_id", courseId);

        if (enrErr) throw enrErr;

        const studentIds = enrollments.map((e) => e.student_id);
        if (studentIds.length === 0) {
          setStudents([]);
          setLoading(false);
          return;
        }

        // 3️⃣ Fetch student profiles
        const { data: profiles, error: profErr } = await supabase
          .from("profiles")
          .select("id, full_name, email")
          .in("id", studentIds);

        if (profErr) throw profErr;

        const merged = profiles.map((p) => {
          const enrollment = enrollments.find((e) => e.student_id === p.id);
          return {
            id: p.id,
            name: p.full_name,
            email: p.email,
            enrolled_at: enrollment?.created_at || null,
          };
        });

        setStudents(merged);
      } catch (err) {
        console.error("Error loading students:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchStudents();
  }, [courseId]);

  if (loading)
    return (
      <div className="flex items-center justify-center h-[70vh] text-gray-500">
        <Loader2 className="animate-spin mr-2" /> Loading students...
      </div>
    );

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Link to={`/course/${courseId}`}>
          <Button variant="outline" size="icon">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <h1 className="text-2xl font-bold">
          Enrolled Students {courseName && `- ${courseName}`}
        </h1>
      </div>

      {students.length === 0 ? (
        <Card>
          <CardContent className="text-center text-gray-500 py-10">
            No students enrolled yet.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {students.map((student) => (
            <Card key={student.id}>
              <CardHeader>
                <CardTitle>{student.name || "Unnamed Student"}</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-gray-600">
                <p>Email: {student.email}</p>
                <p>
                  Enrolled on:{" "}
                  {student.enrolled_at
                    ? new Date(student.enrolled_at).toLocaleDateString()
                    : "Unknown"}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
