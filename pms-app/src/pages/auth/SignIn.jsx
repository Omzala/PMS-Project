// src/pages/auth/SignIn.jsx
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../services/api";

const SignIn = ({ onSignInSuccess }) => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({ email: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    if (error) setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      if (!formData.email || !formData.password) {
        setError("Please fill in all fields");
        setLoading(false);
        return;
      }

      const res = await api.post("/auth/signin", formData);
      const { token, user } = res.data;
      console.log("✅ Sign-in success:", user);

      if (typeof onSignInSuccess === "function") {
        onSignInSuccess(user, token);
      }

      // Route through shared dashboard router so permissions are evaluated centrally
      navigate("/dashboard", { replace: true });
    } catch (err) {
      console.error("❌ Sign in error:", err);
      setError(
        err.response?.data?.message ||
          "Invalid credentials or server error. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div 
      className="min-h-screen flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8 font-sans relative"
      style={{
        backgroundImage: `url('https://ik.imagekit.io/1rs0mzzlk/ChatGPT%20Image%20Nov%2018,%202025,%2011_42_48%20AM.png')`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
      }}
    >
      {/* Minimal Background Overlay */}
      <div className="absolute inset-0 bg-black/5"></div>
      
      <div className="max-w-md w-full relative z-10">
        {/* Minimal Creative Container */}
        <div className="bg-white/95 backdrop-blur-sm p-10 rounded-2xl shadow-2xl border border-white/60">
          
          {/* Centered Logo */}
          <div className="text-center mb-12">
            <div className="flex justify-center">
              <div className="p-3 rounded-xl bg-gradient-to-br from-white to-gray-50 shadow-inner border border-gray-100">
                <img 
                  src="https://ik.imagekit.io/1rs0mzzlk/KANAN%20LOGO.png?updatedAt=1759653336381" 
                  alt="Company Logo" 
                  className="h-12 w-auto object-contain"
                  onError={(e) => {
                    e.target.style.display = 'none';
                  }}
                />
              </div>
            </div>
          </div>

          {/* Minimal Header */}
          <div className="text-center mb-10">
            <h2 className="text-2xl font-light text-gray-800 tracking-wide mb-2">
            WELCOME
            </h2>
            <div className="w-12 h-0.5 bg-gradient-to-r from-gray-300 to-gray-400 mx-auto mb-3"></div>
            <p className="text-sm text-gray-500 font-light tracking-wide">
              Sign in to continue
            </p>
          </div>

          {/* Minimal Error Message */}
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm mb-6 font-normal">
              {error}
            </div>
          )}

          {/* Minimal Form */}
          <form className="space-y-6" onSubmit={handleSubmit}>
            {/* Email Field */}
            <div>
              <label
                htmlFor="email"
                className="block text-xs font-medium text-gray-500 uppercase tracking-wider mb-2"
              >
                Email Address
              </label>
              <div className="relative">
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={formData.email}
                  onChange={handleChange}
                  disabled={loading}
                  className="w-full px-4 py-3 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-gray-400 focus:border-gray-400 transition-all duration-200 font-normal placeholder-gray-400"
                  placeholder="Enter your email"
                />
              </div>
            </div>

            {/* Password Field */}
            <div>
              <label
                htmlFor="password"
                className="block text-xs font-medium text-gray-500 uppercase tracking-wider mb-2"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  value={formData.password}
                  onChange={handleChange}
                  disabled={loading}
                  className="w-full px-4 py-3 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-gray-400 focus:border-gray-400 transition-all duration-200 font-normal placeholder-gray-400 pr-12"
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors text-sm font-medium"
                >
                  {showPassword ? "HIDE" : "SHOW"}
                </button>
              </div>
            </div>

            {/* Sign In Button - Changed to Blue */}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <span className="flex items-center justify-center">
                  <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Signing in...
                </span>
              ) : (
                "Sign In"
              )}
            </button>
          </form>

          {/* Minimal Footer */}
          <div className="text-center mt-8 pt-6 border-t border-gray-100">
            <p className="text-xs text-gray-400">
              Secure access to your workspace
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SignIn;
