import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { ArrowLeft, Upload, FileText, Users, ClipboardList, Plus, Trash2, BookOpen } from 'lucide-react';
import { Label } from '@/components/ui/label';

interface Course {
  id: string;
  title: string;
  description: string;
  course_code: string;
  created_at: string;
  pdf_link?: string;
}

interface CourseMaterial {
  id: string;
  title: string;
  description: string;
  file_url: string;
  file_type: string;
  file_size: number;
  created_at: string;
}

interface Enrollment {
  id: string;
  enrolled_at: string;
  profiles: {
    full_name: string;
    id: string;
  };
}

const ManageCourse = () => {
  const { courseId } = useParams();
  const { profile } = useAuth();
  const { toast } = useToast();
  const [course, setCourse] = useState<Course | null>(null);
  const [materials, setMaterials] = useState<CourseMaterial[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [materialForm, setMaterialForm] = useState({ title: '', description: '', fileUrl: '' });
  const [viewingMaterialId, setViewingMaterialId] = useState<string | null>(null);

  useEffect(() => {
    if (profile && courseId) {
      fetchCourseDetails();
    }
  }, [profile, courseId]);

  const fetchCourseDetails = async () => {
    if (!profile || !courseId) return;

    try {
      // Fetch course details
      const { data: courseData, error: courseError } = await supabase
        .from('courses')
        .select('*')
        .eq('id', courseId)
        .eq('teacher_id', profile.id)
        .single();

      if (courseError) throw courseError;
      setCourse(courseData);

      // Fetch course materials
      const { data: materialsData, error: materialsError } = await supabase
        .from('course_materials')
        .select('*')
        .eq('course_id', courseId)
        .order('created_at', { ascending: false });

      if (materialsError) throw materialsError;
      setMaterials(materialsData || []);

      // ✅ FIXED: Correctly fetch enrolled students using FK join name
      const { data: enrollmentsData, error: enrollmentsError } = await supabase
        .from('course_enrollments')
        .select(`
          id,
          enrolled_at,
          profiles:profiles!course_enrollments_student_id_fkey(
            id,
            full_name
          )
        `)
        .eq('course_id', courseId);

      if (enrollmentsError) throw enrollmentsError;
      setEnrollments(enrollmentsData || []);

    } catch (error) {
      console.error('Error fetching course details:', error);
      toast({
        title: "Error",
        description: "Failed to load course details",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseId) return;

    if (!materialForm.title.trim()) {
      toast({
        title: "Error",
        description: "Please provide a topic name",
        variant: "destructive",
      });
      return;
    }

    if (!materialForm.fileUrl.trim()) {
      toast({
        title: "Error",
        description: "Please provide a PDF Link / Resource URL",
        variant: "destructive",
      });
      return;
    }

    setUploading(true);
    try {
      const { error: dbError } = await supabase
        .from('course_materials')
        .insert({
          course_id: courseId,
          title: materialForm.title,
          description: materialForm.description || '',
          file_url: materialForm.fileUrl,
          file_type: 'application/pdf',
          file_size: 0,
        });

      if (dbError) throw dbError;

      toast({
        title: "Success",
        description: "Topic material added successfully",
      });

      setMaterialForm({ title: '', description: '', fileUrl: '' });
      fetchCourseDetails();

    } catch (error) {
      console.error('Error saving material:', error);
      toast({
        title: "Error",
        description: "Failed to save course material",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleUnenrollStudent = async (enrollmentId: string) => {
    try {
      const { error } = await supabase
        .from('course_enrollments')
        .delete()
        .eq('id', enrollmentId);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Student unenrolled successfully",
      });

      fetchCourseDetails();
    } catch (error) {
      console.error('Error unenrolling student:', error);
      toast({
        title: "Error",
        description: "Failed to unenroll student",
        variant: "destructive",
      });
    }
  };

  const deleteMaterial = async (materialId: string, fileUrl: string) => {
    try {
      if (fileUrl.includes('firebasestorage.googleapis.com')) {
        const fileName = fileUrl.split('/').pop();
        if (fileName) {
          await supabase.storage.from('course-materials').remove([fileName]);
        }
      }

      const { error } = await supabase
        .from('course_materials')
        .delete()
        .eq('id', materialId);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Course material deleted successfully",
      });

      fetchCourseDetails();
    } catch (error) {
      console.error('Error deleting material:', error);
      toast({
        title: "Error",
        description: "Failed to delete course material",
        variant: "destructive",
      });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!course) {
    return (
      <div className="p-6">
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <h3 className="text-lg font-semibold mb-2">Course not found</h3>
            <p className="text-muted-foreground mb-4">
              The course you're looking for doesn't exist or you don't have permission to access it.
            </p>
            <Link to="/courses">
              <Button>Back to My Courses</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const getEmbeddableUrl = (url: string) => {
    if (!url) return "";
    if (url.includes("drive.google.com")) {
      return url.replace(/\/view(\?usp=sharing)?$/, "/preview").replace("/view?", "/preview?");
    }
    return url;
  };

  return (
    <div className="p-6">
      <div className="flex items-center gap-4 mb-6">
        <Link to="/courses">
          <Button variant="outline" size="icon">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-3xl font-bold">{course.title}</h1>
          <p className="text-muted-foreground flex items-center gap-2">
            <span>{course.course_code}</span>
            {course.pdf_link && (
              <>
                <span>•</span>
                <a
                  href={course.pdf_link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center text-sm font-semibold text-indigo-600 hover:text-indigo-800 hover:underline gap-1"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Syllabus PDF
                </a>
              </>
            )}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              Enrolled Students ({enrollments.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {enrollments.length === 0 ? (
              <p className="text-muted-foreground">No students enrolled yet</p>
            ) : (
              <div className="space-y-3">
                {enrollments.map((enrollment) => (
                  <div key={enrollment.id} className="flex items-center justify-between p-3 border rounded-lg">
                    <div>
                      <p className="font-medium">{enrollment.profiles.full_name}</p>
                      <p className="text-sm text-muted-foreground">
                        Enrolled {new Date(enrollment.enrolled_at).toLocaleDateString()}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleUnenrollStudent(enrollment.id)}
                    >
                      <Trash2 className="h-4 w-4 mr-2" />
                      Unenroll
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plus className="h-5 w-5" />
              Add Topic Material
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmitMaterial} className="space-y-4">
              <div>
                <Label htmlFor="topicName">Topic Name</Label>
                <Input
                  id="topicName"
                  value={materialForm.title}
                  onChange={(e) => setMaterialForm(prev => ({ ...prev, title: e.target.value }))}
                  placeholder="Enter topic name"
                  required
                />
              </div>
              <div>
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  value={materialForm.description}
                  onChange={(e) => setMaterialForm(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Enter topic description"
                />
              </div>
              <div>
                <Label htmlFor="fileUrl">PDF Link / Resource URL</Label>
                <Input
                  id="fileUrl"
                  value={materialForm.fileUrl || ''}
                  onChange={(e) => setMaterialForm(prev => ({ ...prev, fileUrl: e.target.value }))}
                  placeholder="Enter PDF Link / Resource URL"
                  required
                />
              </div>
              <Button type="submit" disabled={uploading} className="w-full">
                {uploading ? "Saving..." : "Add Topic Material"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Course Materials ({materials.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {materials.length === 0 ? (
            <p className="text-muted-foreground">No materials uploaded yet</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {materials.map((material) => (
                <Card key={material.id} className="flex flex-col justify-between">
                  <CardHeader className="flex flex-col space-y-2 pb-2">
                    <CardTitle className="text-lg flex items-center justify-between gap-2">
                      <span className="truncate">{material.title}</span>
                      <a href={material.file_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-3 py-1 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors text-xs font-medium flex-shrink-0">
                        Open in Google Drive
                      </a>
                    </CardTitle>
                    <CardDescription>{material.description}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4 mt-auto">
                    <div className="flex items-center justify-between">
                      <div className="text-xs text-muted-foreground">
                        {material.file_size > 0 ? `${(material.file_size / 1024 / 1024).toFixed(2)} MB` : 'External URL'}
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setViewingMaterialId(viewingMaterialId === material.id ? null : material.id)}
                        >
                          {viewingMaterialId === material.id ? 'Close' : 'Read Inline'}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => deleteMaterial(material.id, material.file_url)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    {viewingMaterialId === material.id && (
                      <div className="mt-4 border rounded-lg overflow-hidden h-[350px] bg-slate-100 w-full">
                        <object
                          data={getEmbeddableUrl(material.file_url)}
                          type="application/pdf"
                          className="w-full h-full"
                        >
                          <iframe
                            src={getEmbeddableUrl(material.file_url)}
                            className="w-full h-full"
                            title={material.title}
                            frameBorder="0"
                          />
                        </object>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="mt-6 flex gap-4">
        <Link to={`/course/${courseId}/quizzes`}>
          <Button>
            <ClipboardList className="h-4 w-4 mr-2" />
            Manage Quizzes
          </Button>
        </Link>
        <Link to={`/course/${courseId}/analytics`}>
          <Button variant="outline">
            <BookOpen className="h-4 w-4 mr-2" />
            View Analytics
          </Button>
        </Link>
      </div>
    </div>
  );
};

export default ManageCourse;
