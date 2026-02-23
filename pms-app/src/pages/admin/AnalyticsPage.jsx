import React from 'react';
import { motion } from 'framer-motion';
import { BarChart3, Rocket, Sparkles, Timer } from 'lucide-react';
import AdminPageShell from '../../components/shared/AdminPageShell';

export const AnalyticsPage = () => {
  return (
    <AdminPageShell title="" subtitle="" description="" actions={null}>
      <div className="relative min-h-[80vh] w-full overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-gray-200">
        {/* Animated Background Elements */}
        <div className="absolute inset-0 overflow-hidden">
          <motion.div
            className="absolute -right-20 -top-20 h-96 w-96 rounded-full bg-blue-50/50 mix-blend-multiply blur-3xl"
            animate={{
              scale: [1, 1.2, 1],
              opacity: [0.3, 0.5, 0.3],
            }}
            transition={{
              duration: 8,
              repeat: Infinity,
              ease: "easeInOut"
            }}
          />
          <motion.div
            className="absolute -left-20 bottom-0 h-96 w-96 rounded-full bg-indigo-50/50 mix-blend-multiply blur-3xl"
            animate={{
              scale: [1.2, 1, 1.2],
              opacity: [0.3, 0.5, 0.3],
            }}
            transition={{
              duration: 8,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 2
            }}
          />
        </div>

        {/* Content Container */}
        <div className="relative flex h-full min-h-[80vh] flex-col items-center justify-center p-8 text-center bg-white/30 backdrop-blur-sm">

          {/* Animated Icon Container */}
          <motion.div
            className="mb-8 relative"
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", duration: 0.8 }}
          >
            <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl bg-gradient-to-br from-indigo-500 to-blue-600 shadow-xl shadow-blue-200">
              <BarChart3 className="h-10 w-10 text-white" />

              {/* Floating Elements */}
              <motion.div
                className="absolute -right-4 -top-4 rounded-xl bg-white p-2 shadow-lg"
                animate={{ y: [0, -10, 0] }}
                transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
              >
                <Sparkles className="h-5 w-5 text-yellow-500" />
              </motion.div>

              <motion.div
                className="absolute -bottom-4 -left-4 rounded-xl bg-white p-2 shadow-lg"
                animate={{ y: [0, 10, 0] }}
                transition={{ duration: 3.5, repeat: Infinity, ease: "easeInOut", delay: 1 }}
              >
                <Rocket className="h-5 w-5 text-indigo-500" />
              </motion.div>
            </div>

            {/* Pulse Effect */}
            <div className="absolute inset-0 -z-10 animate-ping rounded-3xl bg-blue-400 opacity-20"></div>
          </motion.div>

          {/* Text Content */}
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.3, duration: 0.5 }}
            className="max-w-xl"
          >
            <h2 className="mb-4 bg-gradient-to-r from-indigo-600 to-blue-600 bg-clip-text text-4xl font-bold text-transparent sm:text-5xl">
              Coming Soon
            </h2>
            <p className="mb-8 text-lg font-medium text-gray-500">
              We're crafting a powerful analytics dashboard to help you track KPis, KRAs, and team performance with precision.
            </p>

            {/* Feature Pills */}
            <div className="flex flex-wrap justify-center gap-3">
              {[
                "Real-time Insights",
                "Performance Trends",
                "Team Analytics",
                "Custom Reports"
              ].map((feature, index) => (
                <motion.span
                  key={feature}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.6 + (index * 0.1) }}
                  className="rounded-full border border-gray-100 bg-white px-4 py-2 text-sm font-semibold text-gray-600 shadow-sm"
                >
                  {feature}
                </motion.span>
              ))}
            </div>


          </motion.div>
        </div>
      </div>
    </AdminPageShell>
  );
};
