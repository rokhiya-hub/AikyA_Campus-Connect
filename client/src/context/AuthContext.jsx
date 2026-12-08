import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { api, setToken, getToken } from "../api/client.js";

const AuthContext = createContext(null);

function normalizeUser(data) {
  const id = data.role === "faculty" || data.role === "coordinator"
    ? data.facultyId || data.sub
    : data.role === "student"
      ? data.studentId || data.sub
      : data.sub;
  return {
    username: data.username,
    role: data.role,
    id,
    name: data.name,
    rollNumber: data.rollNumber,
    facultyId: data.facultyId,
    studentId: data.studentId,
    departmentId: data.departmentId,
    departmentName: data.departmentName,
    classSectionId: data.classSectionId,
    academicYearId: data.academicYearId,
    semesterId: data.semesterId,
    isCoordinator: !!data.isCoordinator,
    coordinatorDepartmentIds: data.coordinatorDepartmentIds || [],
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    api
      .me()
      .then((data) => setUser(normalizeUser(data)))
      .catch(() => setToken(null))
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (username, password, accountType) => {
    const data = await api.login(username, password, accountType);
    setToken(data.token);
    setUser(normalizeUser(data));
    return data;
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
