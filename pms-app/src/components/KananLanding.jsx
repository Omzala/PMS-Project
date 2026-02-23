import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Target, BarChart3, Users, Globe, TrendingUp, Shield, Clock, CheckCircle, Star, GraduationCap, Building, Users2, ChevronDown, Menu, X, Play, ArrowRight, Sparkles } from 'lucide-react';
import { smoothScrollTo } from '../utils/smoothScrollTo';

export default function HomePage() {
  const navigate = useNavigate();
  const [activeSection, setActiveSection] = useState('hero');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      const sections = ['hero', 'value-prop', 'benefits', 'results', 'features', 'process', 'pricing', 'cta'];
      const scrollPosition = window.scrollY + 100;

      for (const section of sections) {
        const element = document.getElementById(section);
        if (element && scrollPosition >= element.offsetTop && scrollPosition < element.offsetTop + element.offsetHeight) {
          setActiveSection(section);
          break;
        }
      }
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToSection = (sectionId) => {
    smoothScrollTo(sectionId, { easing: 'easeOutQuint', updateHash: true });
    setActiveSection(sectionId);
    setMobileMenuOpen(false);
  };

  const scrollToNext = () => {
    const sections = ['hero', 'value-prop', 'benefits', 'results', 'features', 'process', 'pricing', 'cta'];
    const currentIndex = sections.indexOf(activeSection);
    const nextIndex = (currentIndex + 1) % sections.length;
    smoothScrollTo(sections[nextIndex], { easing: 'easeOutQuint', updateHash: true });
  };

  const valueProps = [
    {
      icon: Target,
      title: "Domain-Specific Performance Metrics",
      description: "Pre-built KRAs and KPIs tailored for counselors, relationship managers, and operations teams.",
      color: "#6366f1",
      gradient: "from-purple-500 to-blue-500"
    },
    {
      icon: BarChart3,
      title: "Real-Time Performance Dashboards",
      description: "Monitor counselor productivity, application success rates, and student satisfaction in unified views.",
      color: "#06b6d4",
      gradient: "from-cyan-500 to-blue-500"
    },
    {
      icon: Users,
      title: "Skills-Driven Development",
      description: "Connect employee competencies directly to performance outcomes with personalized development plans.",
      color: "#10b981",
      gradient: "from-emerald-500 to-green-500"
    },
    {
      icon: Globe,
      title: "Multi-Country Compliance",
      description: "Track regulatory adherence across Canada, USA, UK, Germany, Australia, Dubai, and more.",
      color: "#8b5cf6",
      gradient: "from-violet-500 to-purple-500"
    },
    {
      icon: TrendingUp,
      title: "Seamless CRM Integration",
      description: "Synchronize with your existing CRM, HRMS, and student management systems without data silos.",
      color: "#f59e0b",
      gradient: "from-amber-500 to-orange-500"
    },
    {
      icon: Clock,
      title: "Seasonal Adaptability",
      description: "Performance targets that flex with application cycles, ensuring fair evaluation year-round.",
      color: "#3b82f6",
      gradient: "from-blue-500 to-cyan-500"
    }
  ];

  const results = [
    { number: "25-30%", label: "Productivity Improvement", description: "Structured goal setting helps counselors manage more students" },
    { number: "40-50%", label: "Faster Processing", description: "Standardized workflows reduce application processing time" },
    { number: "20-25%", label: "Higher Satisfaction", description: "Better performance management improves student experiences" },
    { number: "35-40%", label: "Better Conversions", description: "Optimized lead management boosts enrollment rates" }
  ];

  const features = [
    {
      role: "Counselors & Advisors",
      icon: GraduationCap,
      items: [
        "Student portfolio tracking (50-60 students)",
        "Response time monitoring (<2 hours)",
        "Application success rate dashboards",
        "NPS-based satisfaction scoring"
      ],
      color: "#6366f1",
      gradient: "bg-gradient-to-br from-purple-500 to-blue-500"
    },
    {
      role: "Business Development",
      icon: Building,
      items: [
        "University partnership KPIs",
        "Lead source analytics and ROI tracking",
        "Conversion rate monitoring by channel",
        "Revenue attribution per partnership"
      ],
      color: "#06b6d4",
      gradient: "bg-gradient-to-br from-cyan-500 to-blue-500"
    },
    {
      role: "Operations Teams",
      icon: Users2,
      items: [
        "Document processing accuracy (>99.5%)",
        "Compliance audit scores (>95%)",
        "Visa success rate tracking",
        "Process adherence monitoring"
      ],
      color: "#10b981",
      gradient: "bg-gradient-to-br from-emerald-500 to-green-500"
    },
    {
      role: "Management",
      icon: BarChart3,
      items: [
        "Organization-wide KRA achievement",
        "Team performance comparisons",
        "Skills gap analysis",
        "Predictive performance analytics"
      ],
      color: "#8b5cf6",
      gradient: "bg-gradient-to-br from-violet-500 to-purple-500"
    }
  ];

  const processSteps = [
    {
      step: "1",
      title: "Define Strategic KRAs",
      description: "Set qualitative, long-term outcomes aligned with your organizational mission using our template library.",
      color: "#6366f1",
      gradient: "from-purple-500 to-blue-500"
    },
    {
      step: "2",
      title: "Create Measurable KPIs",
      description: "Develop 3-7 quantitative metrics for each KRA with monthly and quarterly tracking.",
      color: "#06b6d4",
      gradient: "from-cyan-500 to-blue-500"
    },
    {
      step: "3",
      title: "Map Skills to Performance",
      description: "Align employee competencies with KPIs using dynamic weighting based on skill proficiency.",
      color: "#10b981",
      gradient: "from-emerald-500 to-green-500"
    },
    {
      step: "4",
      title: "Review, Refine, Grow",
      description: "360-degree feedback integration and AI-driven insights for continuous improvement.",
      color: "#8b5cf6",
      gradient: "from-violet-500 to-purple-500"
    }
  ];

  const navItems = [
    { id: 'hero', label: 'Home' },
    { id: 'value-prop', label: 'Why Kanan' },
    { id: 'benefits', label: 'Benefits' },
    { id: 'results', label: 'Results' },
    { id: 'features', label: 'Features' },
    { id: 'process', label: 'How It Works' },
    { id: 'pricing', label: 'Pricing' },
    { id: 'cta', label: 'Get Started' }
  ];

  return (
    <div
      className="min-h-screen scroll-smooth overflow-x-hidden relative text-gray-900"
      style={{
        backgroundImage:
          "url('https://ik.imagekit.io/1rs0mzzlk/ChatGPT%20Image%20Nov%2018,%202025,%2011_42_48%20AM.png?updatedAt=1763446444308')",
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
      }}
    >
      <style>{`
        @keyframes fadeInUp {
          from {
            opacity: 0;
            transform: translateY(30px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        
        @keyframes float {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-10px); }
        }
        
        @keyframes gradientShift {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
        
        @keyframes shimmer {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
        
        .animate-fade-in-up {
          animation: fadeInUp 0.8s ease-out forwards;
        }
        
        .animate-float {
          animation: float 3s ease-in-out infinite;
        }
        
        .animate-gradient {
          background: linear-gradient(-45deg, #6366f1, #06b6d4, #10b981, #8b5cf6);
          background-size: 400% 400%;
          animation: gradientShift 8s ease infinite;
        }
        
        .animate-shimmer {
          position: relative;
          overflow: hidden;
        }
        
        .animate-shimmer::before {
          content: '';
          position: absolute;
          top: 0;
          left: -100%;
          width: 100%;
          height: 100%;
          background: linear-gradient(90deg, transparent, rgba(255,255,255,0.4), transparent);
          animation: shimmer 2s infinite;
        }
        
        .glass-effect {
          background: rgba(255, 255, 255, 0.1);
          backdrop-filter: blur(10px);
          border: 1px solid rgba(255, 255, 255, 0.2);
        }
        
        .text-gradient {
          background: linear-gradient(135deg, #6366f1 0%, #06b6d4 50%, #10b981 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
        }
        
        .hover-lift {
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }
        
        .hover-lift:hover {
          transform: translateY(-8px);
          box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
        }

        .section-padding {
          padding: 5rem 1rem;
        }

        @media (min-width: 768px) {
          .section-padding {
            padding: 8rem 2rem;
          }
        }

        .floating-shapes {
          position: absolute;
          width: 100%;
          height: 100%;
          overflow: hidden;
          z-index: 0;
        }

        .floating-shape {
          position: absolute;
          border-radius: 50%;
          background: linear-gradient(135deg, rgba(99, 102, 241, 0.1) 0%, rgba(6, 182, 212, 0.1) 100%);
          animation: float 6s ease-in-out infinite;
        }
      `}</style>



      {/* Mobile Menu */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 bg-white z-50 lg:hidden animate-fade-in-up">
          <div className="flex flex-col h-full">
            <div className="flex justify-between items-center p-6 border-b border-gray-100">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 bg-gradient-to-r from-purple-500 to-blue-500 rounded-lg flex items-center justify-center">
                  <Sparkles className="w-5 h-5 text-white" />
                </div>
                <span className="text-xl font-bold text-gray-900">Kanan</span>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="w-6 h-6 text-gray-600" />
              </button>
            </div>
            <div className="flex-1 p-6 overflow-y-auto">
              <div className="space-y-2">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => scrollToSection(item.id)}
                    className={`block w-full text-left p-4 rounded-xl transition-colors duration-200 text-lg font-semibold ${activeSection === item.id
                      ? 'bg-gray-100 text-gray-900'
                      : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                      }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="mt-8 space-y-3">
                <Link
                  to="/signin"
                  className="block w-full text-center p-4 text-white bg-gradient-to-r from-purple-500 to-blue-500 rounded-xl font-semibold hover:shadow-lg text-lg transition-colors"
                >
                  Sign In
                </Link>


              </div>
            </div>
          </div>
        </div>
      )}

      {/* Navigation */}
      <nav className="fixed top-4 left-0 right-0 z-40 px-4 sm:px-6">
        <div className="w-full max-w-[calc(100%-1.5rem)] sm:max-w-[calc(100%-3rem)] mx-auto flex items-center justify-between px-4 sm:px-6 py-3 rounded-full border border-white/40 bg-white/85 backdrop-blur-xl shadow-xl">
          <div className="flex items-center space-x-3">
            <img
              src="https://ik.imagekit.io/1rs0mzzlk/KANAN%20LOGO.png?updatedAt=1759653336381"
              alt="Kanan PMS logo"
              className="h-10 sm:h-12 w-auto object-contain drop-shadow-lg"
            />
          </div>

          {/* Desktop Navigation */}
          <div className="hidden lg:flex items-center space-x-2">
            {navItems.slice(1, -1).map((item) => (
              <button
                key={item.id}
                onClick={() => scrollToSection(item.id)}
                className={`text-sm font-semibold px-4 py-2 rounded-full transition-colors duration-300 ${activeSection === item.id
                  ? 'bg-gray-100 text-gray-900'
                  : 'text-gray-700 hover:text-gray-900 hover:bg-white/50'
                  }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="hidden lg:flex items-center space-x-3">
            <Link
              to="/signin"
              className="px-6 py-2 bg-gradient-to-r from-purple-500 to-blue-500 text-white rounded-full font-semibold transition-shadow text-sm shadow-lg hover:shadow-xl"
            >
              Sign In
            </Link>
          </div>

          {/* Mobile Menu Button */}
          <button
            className="lg:hidden p-2 rounded-full bg-white/70 border border-white/60 shadow-md transition-colors"
            onClick={() => setMobileMenuOpen(true)}
          >
            <Menu className="w-6 h-6 text-gray-600" />
          </button>
        </div>
      </nav>

      {/* Hero Section */}
      <section id="hero" className="min-h-screen flex items-center justify-center section-padding pt-24 relative overflow-hidden">
        <div className="w-full max-w-[calc(100%-1.5rem)] sm:max-w-[calc(100%-3rem)] mx-auto text-center relative z-10 px-4 py-10 rounded-[36px] border border-white/30 bg-white/65 backdrop-blur-2xl shadow-[0_30px_80px_rgba(4,10,34,0.25)]">
          {/* Animated Badge */}
          <div className="inline-flex items-center px-4 py-2 bg-white rounded-full shadow-lg border border-gray-100 mb-8 animate-fade-in-up hover-lift cursor-pointer group">
            <div className="w-2 h-2 bg-gradient-to-r from-purple-500 to-blue-500 rounded-full mr-2 animate-pulse"></div>
            <span className="text-sm font-semibold text-gray-700 group-hover:text-gray-900">Built for Study Abroad Organization</span>
            <ArrowRight className="w-4 h-4 ml-2 text-gray-400 group-hover:text-gray-600 transform group-hover:translate-x-1 transition-transform" />
          </div>

          {/* Main Heading */}
          <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-gray-900 mb-6 animate-fade-in-up delay-100 leading-tight">
            Transform{' '}
            <span className="text-gradient bg-gradient-to-r from-purple-600 via-blue-600 to-cyan-600">Performance</span>
            <br />
            for Study Abroad Teams
          </h1>

          <p className="text-lg md:text-xl text-gray-600 mb-10 leading-relaxed mx-auto font-light animate-fade-in-up delay-200">
            The first performance management system built specifically for educational consulting.
            Align your team's goals with student success through intelligent KRAs, real-time KPIs, and skills-based development.
          </p>

          {/* CTA Buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-center space-y-4 sm:space-y-0 sm:space-x-6 mb-16 animate-fade-in-up delay-300">
            <button
              onClick={() => navigate('/signin')}
              className="px-8 py-4 bg-gradient-to-r from-purple-600 to-blue-600 text-white rounded-xl font-bold text-lg shadow-2xl hover:shadow-3xl transition-all hover:scale-105 w-full sm:w-auto group relative overflow-hidden"
            >
              <span className="relative z-10 flex items-center">
                Start Today
                <ArrowRight className="w-5 h-5 ml-2 transform group-hover:translate-x-1 transition-transform" />
              </span>
            </button>
            <button
              onClick={() => scrollToSection('process')}
              className="px-8 py-4 bg-white text-gray-700 border border-gray-300 rounded-xl font-bold text-lg hover:border-gray-400 transition-all w-full sm:w-auto group flex items-center hover:shadow-lg"
            >
              <Play className="w-5 h-5 mr-2 text-purple-600" />
              See How It Works
            </button>
          </div>

          {/* Stats */}
          <div className="flex flex-col lg:flex-row items-center justify-center space-y-6 lg:space-y-0 lg:space-x-12 text-gray-600 animate-fade-in-up delay-400">
            <div className="flex items-center space-x-4 p-4 bg-white rounded-2xl shadow-lg border border-gray-100">
              <div className="flex -space-x-3">
                <div className="w-10 h-10 rounded-full border-2 border-white bg-gradient-to-r from-purple-500 to-blue-500 shadow-lg"></div>
                <div className="w-10 h-10 rounded-full border-2 border-white bg-gradient-to-r from-cyan-500 to-blue-500 shadow-lg"></div>
                <div className="w-10 h-10 rounded-full border-2 border-white bg-gradient-to-r from-green-500 to-emerald-500 shadow-lg"></div>
              </div>
              <div className="text-left">
                <div className="font-bold text-gray-900">32 Departments</div>
                <div className="text-sm">500+ Employees</div>
              </div>
            </div>

            <div className="flex items-center space-x-3 p-4 bg-white rounded-2xl shadow-lg border border-gray-100">
              <div className="flex">
                {[1, 2, 3, 4, 5].map((i) => (
                  <Star key={i} className="w-5 h-5 text-yellow-400 fill-current" />
                ))}
              </div>
              <div>
                <div className="font-bold text-gray-900">Industry-Validated</div>
                <div className="text-sm">Proven framework</div>
              </div>
            </div>
          </div>

          {/* Scroll Down Indicator */}

        </div>
      </section>

      {/* Value Proposition */}
      <section id="value-prop" className="section-padding relative overflow-hidden">
        <div className="w-full max-w-[calc(100%-1.5rem)] sm:max-w-[calc(100%-3rem)] mx-auto text-center px-6 py-12 relative z-10 rounded-[32px] border border-white/30 bg-white/70 backdrop-blur-xl shadow-[0_25px_70px_rgba(5,11,35,0.25)]">
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold text-gray-900 mb-6">
            Built for Study Abroad.
            <span className="block text-gradient bg-gradient-to-r from-purple-600 to-blue-600 mt-2">Powered by Kanan.</span>
          </h2>
          <p className="text-lg md:text-xl text-gray-600 mx-auto leading-relaxed">
            Unlike generic HR tools, Kanan PMS understands the unique challenges of educational consulting—from seasonal application cycles
            to multi-country compliance requirements. We've integrated proven industry frameworks with intelligent performance tracking
            to help your organization scale while maintaining exceptional student service.
          </p>
        </div>
      </section>

      {/* Key Benefits */}
      <section id="benefits" className="section-padding relative overflow-hidden">
        <div className="w-full max-w-[calc(100%-1.5rem)] sm:max-w-[calc(100%-3rem)] mx-auto px-6 py-12 relative z-10 rounded-[32px] border border-white/25 bg-white/65 backdrop-blur-xl shadow-[0_25px_70px_rgba(4,10,34,0.3)]">
          <div className="text-center mb-20">
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold text-gray-900 mb-6">
              Everything Your Team Needs to{' '}
              <span className="text-gradient bg-gradient-to-r from-purple-600 to-cyan-600">Progress</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {valueProps.map((item, index) => {
              const Icon = item.icon;
              return (
                <div
                  key={index}
                  className="group p-8 bg-white rounded-2xl border border-gray-200 hover-lift cursor-pointer shadow-lg hover:shadow-2xl transition-all duration-300"
                  style={{ animationDelay: `${index * 0.1}s` }}
                >
                  <div className={`w-14 h-14 rounded-xl flex items-center justify-center mb-6 transition-all group-hover:scale-110 shadow-lg bg-gradient-to-r ${item.gradient}`}>
                    <Icon className="w-7 h-7 text-white" />
                  </div>
                  <h3 className="text-xl font-bold text-gray-900 mb-4 group-hover:text-gray-800 transition-colors">{item.title}</h3>
                  <p className="text-gray-600 leading-relaxed group-hover:text-gray-700 transition-colors">{item.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Results Section */}
      <section id="results" className="text-gray-900 section-padding relative overflow-hidden">
        <div className="w-full max-w-[calc(100%-1.5rem)] sm:max-w-[calc(100%-3rem)] mx-auto text-center px-6 py-12 relative z-10 rounded-[32px] border border-white/30 bg-white/70 backdrop-blur-xl shadow-[0_25px_70px_rgba(5,11,35,0.3)]">
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-16">Measurable Success Stories</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
            {results.map((result, index) => (
              <div key={index} className="text-center group">
                <div className="glass-effect rounded-2xl p-8 hover-lift border border-white/20 backdrop-blur-sm text-gray-900">
                  <div className="text-4xl md:text-5xl font-extrabold mb-4 group-hover:scale-110 transition-transform bg-gradient-to-r from-blue-700 via-purple-600 to-cyan-500 bg-clip-text text-transparent drop-shadow-sm">
                    {result.number}
                  </div>
                  <div className="text-xl font-semibold mb-3">{result.label}</div>
                  <div className="text-gray-600">{result.description}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features by Role */}
      <section id="features" className="section-padding relative overflow-hidden">
        <div className="w-full max-w-[calc(100%-1.5rem)] sm:max-w-[calc(100%-3rem)] mx-auto px-6 py-12 relative z-10 rounded-[32px] border border-white/30 bg-white/70 backdrop-blur-xl shadow-[0_25px_70px_rgba(5,11,35,0.3)]">
          <div className="text-center mb-20">
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold text-gray-900 mb-6">
              Role-Specific{' '}
              <span className="text-gradient bg-gradient-to-r from-purple-600 to-pink-600">Performance Tools</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {features.map((feature, index) => {
              const Icon = feature.icon;
              return (
                <div
                  key={index}
                  className="bg-white rounded-2xl p-8 hover-lift border border-gray-200 shadow-lg hover:shadow-2xl transition-all duration-300 group"
                >
                  <div className="flex items-center mb-6">
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center mr-4 shadow-lg ${feature.gradient}`}>
                      <Icon className="w-6 h-6 text-white" />
                    </div>
                    <h3 className="text-2xl font-bold text-gray-900 group-hover:text-gray-800">{feature.role}</h3>
                  </div>
                  <ul className="space-y-3">
                    {feature.items.map((item, itemIndex) => (
                      <li key={itemIndex} className="flex items-start text-gray-600 group-hover:text-gray-700 transition-colors">
                        <CheckCircle className="w-5 h-5 mr-3 flex-shrink-0 mt-0.5" style={{ color: feature.color }} />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="process" className="section-padding relative overflow-hidden">
        <div className="w-full max-w-[calc(100%-1.5rem)] sm:max-w-[calc(100%-3rem)] mx-auto text-center px-6 py-12 relative z-10 rounded-[32px] border border-white/30 bg-white/70 backdrop-blur-xl shadow-[0_25px_70px_rgba(5,11,35,0.3)]">
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold text-gray-900 mb-6">
            From Strategy to Success in{' '}
            <span className="text-gradient bg-gradient-to-r from-green-600 to-cyan-600">Four Steps</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 mt-16">
            {processSteps.map((step, index) => (
              <div key={index} className="text-center group">
                <div className={`w-20 h-20 rounded-full flex items-center justify-center text-white text-2xl font-bold mx-auto mb-6 transition-all group-hover:scale-110 shadow-lg bg-gradient-to-r ${step.gradient} relative`}>
                  {step.step}
                  <div className="absolute inset-0 rounded-full bg-white opacity-0 group-hover:opacity-20 transition-opacity"></div>
                </div>
                <h3 className="text-xl font-bold text-gray-900 mb-4 group-hover:text-gray-800">{step.title}</h3>
                <p className="text-gray-600 leading-relaxed group-hover:text-gray-700">{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing CTA */}
      <section id="pricing" className="text-gray-900 text-center section-padding relative overflow-hidden">
        <div className="w-full max-w-[calc(100%-1.5rem)] sm:max-w-[calc(100%-3rem)] mx-auto px-6 py-12 relative z-10 rounded-[32px] border border-white/30 bg-white/70 backdrop-blur-xl shadow-[0_25px_70px_rgba(5,11,35,0.3)]">
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-6">Free to Get Started. Built to Scale.</h2>
          <p className="text-lg md:text-xl text-gray-600 mb-10 mx-auto">
            Kanan PMS is currently available at no cost while we perfect the platform with early adopters.
            Join innovative study abroad organizations transforming how they manage performance.
          </p>

          <div className="glass-effect rounded-2xl p-8 backdrop-blur-sm border border-white/20 max-w-2xl mx-auto mb-10 hover-lift">
            <h3 className="text-2xl font-bold mb-6">What's Included:</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-left">
              {['Unlimited users across all roles', 'Complete KRA/KPI framework', 'Skills mapping and development planning',
                'Real-time dashboards and reporting', 'CRM and system integrations', 'Priority support and onboarding'].map((item, index) => (
                  <div key={index} className="flex items-start group">
                    <CheckCircle className="w-5 h-5 mr-3 flex-shrink-0 mt-0.5 text-cyan-500 group-hover:text-cyan-400 transition-colors" />
                    <span className="text-gray-700 group-hover:text-gray-900 transition-colors">{item}</span>
                  </div>
                ))}
            </div>
          </div>

          <button
            onClick={() => navigate('/signin')}
            className="px-8 py-4 bg-gradient-to-r from-cyan-500 to-blue-500 text-white rounded-xl font-bold text-lg shadow-2xl hover:shadow-3xl transition-all hover:scale-105"
          >
            Get Access
          </button>
        </div>
      </section>

      {/* Final CTA */}
      <section id="cta" className="text-center section-padding relative overflow-hidden">
        <div className="w-full max-w-[calc(100%-1.5rem)] sm:max-w-[calc(100%-3rem)] mx-auto px-6 py-12 relative z-10 rounded-[32px] border border-white/30 bg-white/70 backdrop-blur-xl shadow-[0_25px_70px_rgba(5,11,35,0.3)]">
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold text-gray-900 mb-6">Ready to Transform Your Team's Performance?</h2>
          <p className="text-lg md:text-xl text-gray-600 mb-10">
            Stop adapting generic HR tools to fit your study abroad organization. Start with a system designed specifically for your industry's unique challenges and opportunities.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center space-y-4 sm:space-y-0 sm:space-x-6 mb-12">
            <button
              onClick={() => navigate('/signin')}
              className="px-8 py-4 bg-gradient-to-r from-purple-600 to-blue-600 text-white rounded-xl font-bold text-lg shadow-xl hover:shadow-2xl transition-all hover:scale-105 w-full sm:w-auto group"
            >
              <span className="flex items-center">
                Start Free
                <ArrowRight className="w-5 h-5 ml-2 transform group-hover:translate-x-1 transition-transform" />
              </span>
            </button>
            <button
              onClick={() => scrollToSection('process')}
              className="px-8 py-4 bg-white text-gray-700 border border-gray-300 rounded-xl font-bold text-lg hover:border-gray-400 transition-all w-full sm:w-auto group flex items-center hover:shadow-lg"
            >
              <Play className="w-5 h-5 mr-2 text-purple-600" />
              Schedule Demo
            </button>
          </div>

          <div className="flex flex-col md:flex-row items-center justify-center space-y-4 md:space-y-0 md:space-x-8 text-gray-500 text-sm">
            <div className="flex items-center space-x-2 bg-gray-50 px-4 py-2 rounded-lg">
              <Shield className="w-4 h-4 text-green-500" />
              <span>Enterprise-grade security</span>
            </div>
            <div className="flex items-center space-x-2 bg-gray-50 px-4 py-2 rounded-lg">
              <BarChart3 className="w-4 h-4 text-blue-500" />
              <span>Based on proven industry frameworks</span>
            </div>
            <div className="flex items-center space-x-2 bg-gray-50 px-4 py-2 rounded-lg">
              <Globe className="w-4 h-4 text-purple-500" />
              <span>Multi-country support</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
