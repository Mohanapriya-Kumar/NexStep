import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from '@/lib/firebase';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft } from "lucide-react";

interface StudentPerformance {
  id: string;
  full_name: string;
  attempted: boolean;
  average_percentage: number | null;
}

const CourseAnalytics = () => {
  const { courseId } = useParams();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState<StudentPerformance[]>([]);
  const [summary, setSummary] = useState({
    totalStudents: 0,
    attempted: 0,
    notAttempted: 0,
    averageScore: null as number | null,
    highestScore: null as number | null,
    lowestScore: null as number | null,
  });

  useEffect(() => {
    if (courseId) fetchAnalytics();
  }, [courseId]);

  const fetchAnalytics = async () => {
    try {
      setLoading(true);

      // 1️⃣ Get enrolled students for this course
      const { data: enrollments, error: enrollmentsError } = await supabase
        .from("course_enrollments")
        .select("student_id, profiles(full_name)")
        .eq("course_id", courseId);

      if (enrollmentsError) throw enrollmentsError;

      const enrolledStudents = enrollments.map((e) => ({
        id: e.student_id,
        full_name: e.profiles?.full_name || "Unknown",
      }));

      // 2️⃣ Get all quizzes for this course
      const { data: quizzes, error: quizError } = await supabase
        .from("quizzes")
        .select("id")
        .eq("course_id", courseId);

      if (quizError) throw quizError;
      const quizIds = quizzes.map((q) => q.id);

      // 3️⃣ Get all quiz attempts by those students for those quizzes
      const { data: attempts, error: attemptsError } = await supabase
        .from("quiz_attempts")
        .select("student_id, percentage")
        .in("quiz_id", quizIds.length > 0 ? quizIds : ["00000000-0000-0000-0000-000000000000"]);

      if (attemptsError) throw attemptsError;

      // 4️⃣ Compute per-student performance
      const studentStats: StudentPerformance[] = enrolledStudents.map((student) => {
        const studentAttempts = attempts.filter((a) => a.student_id === student.id);
        const attempted = studentAttempts.length > 0;
        const average_percentage = attempted
          ? studentAttempts.reduce((sum, a) => sum + Number(a.percentage || 0), 0) /
            studentAttempts.length
          : null;
        return { ...student, attempted, average_percentage };
      });

      // 5️⃣ Compute summary metrics
      const attemptedCount = studentStats.filter((s) => s.attempted).length;
      const notAttemptedCount = studentStats.length - attemptedCount;
      const allPercentages = studentStats
        .map((s) => s.average_percentage)
        .filter((v): v is number => v !== null);

      const avgScore =
        allPercentages.length > 0
          ? allPercentages.reduce((a, b) => a + b, 0) / allPercentages.length
          : null;
      const highScore = allPercentages.length > 0 ? Math.max(...allPercentages) : null;
      const lowScore = allPercentages.length > 0 ? Math.min(...allPercentages) : null;

      setStudents(studentStats);
      setSummary({
        totalStudents: studentStats.length,
        attempted: attemptedCount,
        notAttempted: notAttemptedCount,
        averageScore: avgScore,
        highestScore: highScore,
        lowestScore: lowScore,
      });
    } catch (err) {
      console.error(err);
      toast({
        title: "Error loading analytics",
        description: "Something went wrong while loading analytics data.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="flex items-center gap-4 mb-6">
        <Link to={`/course/${courseId}`}>
          <Button variant="outline" size="icon">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <h1 className="text-3xl font-bold">Course Analytics</h1>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-6">
        <Card><CardHeader><CardTitle>📚 Total Students</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold">{summary.totalStudents}</p></CardContent></Card>

        <Card><CardHeader><CardTitle>✅ Attempted</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold">{summary.attempted}</p></CardContent></Card>

        <Card><CardHeader><CardTitle>🕓 Not Attempted</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold">{summary.notAttempted}</p></CardContent></Card>

        <Card><CardHeader><CardTitle>📈 Average Score</CardTitle></CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              {summary.averageScore !== null ? `${summary.averageScore.toFixed(1)}%` : "—"}
            </p>
          </CardContent></Card>

        <Card><CardHeader><CardTitle>🏆 Highest Score</CardTitle></CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              {summary.highestScore !== null ? `${summary.highestScore.toFixed(1)}%` : "—"}
            </p>
          </CardContent></Card>

        <Card><CardHeader><CardTitle>😓 Lowest Score</CardTitle></CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              {summary.lowestScore !== null ? `${summary.lowestScore.toFixed(1)}%` : "—"}
            </p>
          </CardContent></Card>
      </div>

      {/* Student Performance Table */}
      <Card>
        <CardHeader>
          <CardTitle>🧾 Student Performance List</CardTitle>
        </CardHeader>
        <CardContent>
          {students.length === 0 ? (
            <p className="text-muted-foreground">No students enrolled yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full border border-gray-200 rounded-lg">
                <thead>
                  <tr className="bg-gray-50 text-left">
                    <th className="p-3 border-b">Name</th>
                    <th className="p-3 border-b">Attempted</th>
                    <th className="p-3 border-b">Average %</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((s) => (
                    <tr key={s.id} className="hover:bg-gray-50">
                      <td className="p-3 border-b">{s.full_name}</td>
                      <td className="p-3 border-b">
                        {s.attempted ? "✅ Yes" : "❌ No"}
                      </td>
                      <td className="p-3 border-b">
                        {s.average_percentage !== null
                          ? `${s.average_percentage.toFixed(1)}%`
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default CourseAnalytics;
