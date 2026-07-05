import { Navigate } from 'react-router-dom';
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/AppSidebar';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { LogOut } from 'lucide-react';

interface LayoutProps {
  children: React.ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  const { user, profile, loading, signOut } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  // Strict role-based auth guards
  if (profile) {
    const path = window.location.pathname;
    
    const isTeacherRoute = [
      '/create-course',
      '/courses',
      '/course'
    ].some(p => path.startsWith(p)) && !path.endsWith('/student') && !path.includes('/student/quiz');

    const isStudentRoute = [
      '/browse-courses',
      '/my-courses',
    ].some(p => path.startsWith(p)) || path.endsWith('/student') || path.includes('/student/quiz');

    if (isTeacherRoute && profile.role !== 'teacher') {
      return <Navigate to="/" replace />;
    }
    if (isStudentRoute && profile.role !== 'student') {
      return <Navigate to="/" replace />;
    }
  }

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <AppSidebar />
        
        <main className="flex-1 flex flex-col">
          <header className="h-16 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 flex items-center justify-between px-6">
            <div className="flex items-center gap-4">
              <SidebarTrigger />
              <h1 className="text-lg font-semibold">
                {profile?.role === 'teacher' ? 'Teacher Dashboard' : 'Student Dashboard'}
              </h1>
            </div>
            
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-3">
                <Avatar className="h-8 w-8">
                  <AvatarImage src={profile?.avatar_url} />
                  <AvatarFallback>
                    {profile?.full_name?.split(' ').map(n => n[0]).join('').toUpperCase() || 'U'}
                  </AvatarFallback>
                </Avatar>
                <div className="hidden sm:block">
                  <p className="text-sm font-medium">{profile?.full_name}</p>
                  <p className="text-xs text-muted-foreground capitalize">{profile?.role}</p>
                </div>
              </div>
              
              <Button variant="ghost" size="sm" onClick={() => signOut()}>
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          </header>
          
          <div className="flex-1 overflow-auto flex flex-col justify-between">
            <div className="flex-1">
              {children}
            </div>
            <footer className="border-t py-4 text-center text-xs text-muted-foreground bg-background">
              Developed by Mohanapriya Kumar
            </footer>
          </div>
        </main>
      </div>
    </SidebarProvider>
  );
}