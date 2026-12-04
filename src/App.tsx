import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './layouts/AppShell';
import { SplashScreen } from './components/SplashScreen';
import { Landing } from './pages/Landing';
import { DirectorDashboard } from './pages/admin/DirectorDashboard';
import { Gestion } from './pages/gestion/Gestion';
import { StudentHome } from './pages/student/StudentHome';
import { StudentRegistration } from './pages/registration/StudentRegistration';
import { Privacy } from './pages/Privacy';
import { Classes } from './pages/classes/Classes';
import { BlogList } from './pages/blog/BlogList';
import { BlogPost } from './pages/blog/BlogPost';
import { Events } from './pages/events/Events';
import { Login } from './pages/login/Login';
import { TeacherToday } from './pages/teacher/TeacherToday';
import { StudentAccount } from './pages/student/StudentAccount';
import { RequireRole } from './components/RequireRole';

/**
 * The role-separated product moments plus the public marketing pages, one
 * shell. The catch-all redirect exists so there is no dead end in the demo:
 * any unknown path lands back on the landing page instead of Netlify's 404.
 *
 * Role guards (`RequireRole`) redirect to /ingresar in pilot mode and pass
 * through in demo mode. Hidden navigation is not authorization: the backend
 * checks the session token's role on every action (docs/09 §4).
 */
function App() {
  const [showSplash, setShowSplash] = useState(true);

  return (
    <>
      {showSplash && <SplashScreen onDone={() => setShowSplash(false)} />}
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<Landing />} />
            <Route path="/clases" element={<Classes />} />
            <Route path="/blog" element={<BlogList />} />
            <Route path="/blog/:slug" element={<BlogPost />} />
            <Route path="/eventos" element={<Events />} />
            <Route path="/ingresar" element={<Login />} />
            <Route path="/admin" element={<RequireRole roles={['STAFF']}><DirectorDashboard /></RequireRole>} />
            <Route path="/gestion" element={<RequireRole roles={['STAFF']}><Gestion /></RequireRole>} />
            <Route path="/teacher" element={<RequireRole roles={['TEACHER', 'STAFF']}><TeacherToday /></RequireRole>} />
            <Route path="/reception" element={<Navigate to="/gestion" replace />} />
            <Route path="/student" element={<RequireRole roles={['STUDENT']}><StudentHome /></RequireRole>} />
            <Route path="/student/cuenta" element={<RequireRole roles={['STUDENT']}><StudentAccount /></RequireRole>} />
            {/* /inscripcion is the old, non-persistent mock enrollment form — redirected so nobody's real
                pilot registration is silently lost in the in-memory demo instead of /registro-estudiante. */}
            <Route path="/inscripcion" element={<Navigate to="/registro-estudiante" replace />} />
            <Route path="/registro-estudiante" element={<StudentRegistration />} />
            <Route path="/privacidad" element={<Privacy />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </>
  );
}

export default App;
