// src/pages/teacher/TeacherAnalytics.tsx
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from '@/lib/firebase';
import { db } from '@/lib/firebase';
import { collection, query, onSnapshot } from 'firebase/firestore';
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, ArrowLeft } from "lucide-react";

export default function TeacherAnalytics() {
  const { profile } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);

  // 👇 change this to your actual enrollment table name
  const ENROLL_TABLE = "course_enrollments";

  const [stats, setStats] = useState({
    totalCourses: 0,
    totalStudents: 0,
    attempted: 0,
    notAttempted: 0,
    average: 0,
    highest: 0,
    lowest: 0,
  });

  const loadAnalytics = async () => {
    try {
      if (!profile?.id) return;
      setLoading(true);

      // 1️⃣ Fetch teacher's courses
      const { data: courses, error: courseErr } = await supabase
        .from("courses")
        .select("id")
        .eq("teacher_id", profile.id);

      if (courseErr) throw courseErr;
      if (!courses?.length) {
        setStats({
          totalCourses: 0,
          totalStudents: 0,
          attempted: 0,
          notAttempted: 0,
          average: 0,
          highest: 0,
          lowest: 0,
        });
        setLoading(false);
        return;
      }

      const courseIds = courses.map((c) => c.id);

      // 2️⃣ Fetch enrolled students from actual enrollment table
      const { data: enrollments, error: enrErr } = await supabase
        .from(ENROLL_TABLE)
        .select("student_id")
        .in("course_id", courseIds);

      if (enrErr) throw enrErr;
      const totalStudents = new Set(enrollments?.map((e) => e.student_id)).size;

      // 3️⃣ Fetch quizzes
      const { data: quizzes, error: quizErr } = await supabase
        .from("quizzes")
        .select("id")
        .in("course_id", courseIds);

      if (quizErr) throw quizErr;
      const quizIds = quizzes?.map((q) => q.id) || [];

      // 4️⃣ Fetch attempts
      const { data: attempts, error: attErr } = await supabase
        .from("quiz_attempts")
        .select("student_id, percentage")
        .in("quiz_id", quizIds);

      if (attErr) throw attErr;

      if (!attempts?.length) {
        setStats({
          totalCourses: courseIds.length,
          totalStudents,
          attempted: 0,
          notAttempted: totalStudents,
          average: 0,
          highest: 0,
          lowest: 0,
        });
        setLoading(false);
        return;
      }

      const attemptedStudents = new Set(attempts.map((a) => a.student_id));
      const percentages = attempts.map((a) => Number(a.percentage || 0));

      const average =
        percentages.reduce((sum, p) => sum + p, 0) / percentages.length;
      const highest = Math.max(...percentages);
      const lowest = Math.min(...percentages);

      setStats({
        totalCourses: courseIds.length,
        totalStudents,
        attempted: attemptedStudents.size,
        notAttempted: Math.max(0, totalStudents - attemptedStudents.size),
        average: Number(average.toFixed(2)),
        highest,
        lowest,
      });
    } catch (err) {
      console.error("TeacherAnalytics error:", err);
      setStats({
        totalCourses: 0,
        totalStudents: 0,
        attempted: 0,
        notAttempted: 0,
        average: 0,
        highest: 0,
        lowest: 0,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!profile?.id) return;

    loadAnalytics();

    // Dynamically listen to Firestore collection 'grades' (mapped from 'quiz_attempts')
    const q = query(collection(db, 'grades'));

    const unsubscribe = onSnapshot(q, () => {
      // Re-run fetch on update (avoid full loader spinner during background syncs if desired, but loadAnalytics is fine)
      loadAnalytics();
    }, (error) => {
      console.warn("Real-time listener failed, falling back to one-time fetches:", error);
    });

    return () => unsubscribe();
  }, [profile, toast]);

  if (loading)
    return (
      <div className="flex items-center justify-center h-[70vh] text-gray-500">
        <Loader2 className="animate-spin mr-2" />
        Loading analytics...
      </div>
    );

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Link to="/">
          <Button variant="outline" size="icon">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <h1 className="text-2xl font-bold">Teacher Analytics</h1>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <Card className="text-center">
          <CardHeader><CardTitle>Total Courses</CardTitle></CardHeader>
          <CardContent><p className="text-3xl font-bold">{stats.totalCourses}</p></CardContent>
        </Card>

        <Card className="text-center">
          <CardHeader><CardTitle>Total Students</CardTitle></CardHeader>
          <CardContent><p className="text-3xl font-bold">{stats.totalStudents}</p></CardContent>
        </Card>

        <Card className="text-center">
          <CardHeader><CardTitle>Average Score</CardTitle></CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-blue-600">{stats.average}%</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <Card className="text-center">
          <CardHeader><CardTitle>Students Attempted</CardTitle></CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-green-600">{stats.attempted}</p>
          </CardContent>
        </Card>

        <Card className="text-center">
          <CardHeader><CardTitle>Students Not Attempted</CardTitle></CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-yellow-600">{stats.notAttempted}</p>
          </CardContent>
        </Card>

        <Card className="text-center">
          <CardHeader><CardTitle>Highest / Lowest</CardTitle></CardHeader>
          <CardContent>
            <p className="text-xl font-bold text-emerald-600">
              {stats.highest}% <span className="text-gray-400">/</span>{" "}
              <span className="text-red-600">{stats.lowest}%</span>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
