import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { signIn, resetPassword } from "../../services/authService";

import { motion } from "framer-motion";

import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Heart,
  Puzzle,
  UserRound,
  ClipboardList,
  Sparkles,
  ShieldCheck
} from "lucide-react";

import familyIllustration from "../../assets/illustrations/welcome-family.png";
import Modal from "../../components/common/Modal";

const ABOUT_POINTS = [
  {
    icon: <Heart size={18} />,
    title: "Family-centered",
    text: "Designed to feel supportive and approachable for parents — not clinical or intimidating.",
  },
  {
    icon: <Puzzle size={18} />,
    title: "Development-focused",
    text: "Grounded in everyday developmental milestones and observations you already make at home.",
  },
  {
    icon: <ShieldCheck size={18} />,
    title: "A first step, not a diagnosis",
    text: "SPARK helps you decide whether to seek a professional evaluation — it doesn't replace one.",
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    icon: <UserRound size={18} />,
    title: "Add your child",
    text: "Create a profile with some basic information about your child.",
  },
  {
    icon: <ClipboardList size={18} />,
    title: "Complete the screening",
    text: "Answer a short questionnaire and record a simple guided video activity.",
  },
  {
    icon: <Sparkles size={18} />,
    title: "Get your results",
    text: "Receive an AI-assisted summary and a report you can share with your pediatrician.",
  },
];

const HELP_FAQS = [
  {
    q: "Is my child's information private?",
    a: "Yes. Everything you share is encrypted and only visible to your account.",
  },
  {
    q: "How long does the screening take?",
    a: "Most families finish both the questionnaire and the video activity in under 15 minutes.",
  },
  {
    q: "Is SPARK a diagnosis?",
    a: "No. SPARK is a screening tool, not a diagnostic test. Always follow up with a pediatric professional about your results.",
  },
];


function Welcome() {
  const [showPassword, setShowPassword] = useState(false);
  const [activeModal, setActiveModal] = useState(null); // "about" | "how-it-works" | "help" | null

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();

 const handleLogin = async (event) => {
  event.preventDefault();

  setError("");

  if (!email || !password) {
    setError("Please enter your email and password.");
    return;
  }

  setLoading(true);

  try {
    await signIn(email, password);

    navigate("/dashboard");

  } catch (err) {

    setError(err.message);

  } finally {

    setLoading(false);

  }
};
 const handleForgotPassword = async () => {
  setError("");

  if (!email) {
    setError(
      "Enter your email above first, then click Forgot password."
    );

    return;
  }

  try {

    await resetPassword(email);

    alert(
      "Password reset email sent. Please check your inbox."
    );

  } catch (err) {

    setError(err.message);

  }
};
  return (
    <div className="min-h-screen overflow-hidden bg-[#FFFDF7] text-[#243B67]">

      {/* Background decorations */}

      <div className="pointer-events-none absolute -left-32 -top-32 h-80 w-80 rounded-full bg-[#FFF0B8]" />

      <div className="pointer-events-none absolute right-[-120px] top-20 h-80 w-80 rounded-full bg-[#DFF2FA]" />

      <div className="pointer-events-none absolute bottom-[-180px] left-[-100px] h-96 w-96 rounded-full bg-[#E4F1D5]" />


      {/* Page container */}

      <div className="relative mx-auto flex min-h-screen max-w-[1400px] flex-col px-6 py-7 lg:px-12">


        {/* HEADER */}

        <header className="flex items-center justify-between">

          <div className="flex items-center gap-3">

            {/* Logo */}

            <div className="grid h-12 w-12 grid-cols-2 gap-1 rounded-2xl bg-white p-2 shadow-sm">

              <div className="rounded-lg bg-[#9C83D8]" />
              <div className="rounded-lg bg-[#F6C95B]" />
              <div className="rounded-lg bg-[#70B7E8]" />
              <div className="rounded-lg bg-[#7FC88A]" />

            </div>


            {/* Brand */}

            <div>

              <h1 className="font-[Poppins] text-2xl font-bold tracking-tight">
                SPARK
              </h1>

              <p className="text-xs font-medium text-[#8190A7]">
                Screening Program for Autism Risk in Kids
              </p>

            </div>

          </div>


          <div className="hidden items-center gap-8 text-sm font-semibold text-[#6F7F99] md:flex">

            <button
              onClick={() => setActiveModal("about")}
              className="transition hover:text-[#3978C7]"
            >
              About
            </button>

            <button
              onClick={() => setActiveModal("how-it-works")}
              className="transition hover:text-[#3978C7]"
            >
              How it works
            </button>

            <button
              onClick={() => setActiveModal("help")}
              className="transition hover:text-[#3978C7]"
            >
              Help
            </button>

          </div>

        </header>


        {/* MAIN */}

        <main className="grid flex-1 items-center gap-12 py-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-20">


          {/* LEFT SIDE */}

          <motion.section
            initial={{ opacity: 0, x: -35 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.7 }}
            className="flex flex-col items-center text-center lg:items-start lg:text-left"
          >

            {/* Small label */}

            <div className="mb-6 flex items-center gap-2 rounded-full bg-[#EDF7FF] px-5 py-2 text-sm font-bold text-[#4B83BD]">

              <Puzzle size={16} />

              Supporting little milestones

            </div>


            {/* Heading */}

            <h2 className="max-w-xl font-[Poppins] text-4xl font-bold leading-[1.15] tracking-tight sm:text-5xl lg:text-6xl">
              Understanding
               <span className="block text-[#6E9BE5]">
                 starts early.
               </span>
            </h2>


            {/* Description */}

            <p className="mt-6 max-w-xl text-base leading-7 text-[#71809A] sm:text-lg">

             SPARK provides an accessible first step toward understanding
             your child's developmental needs through gentle, evidence-based
             screening and meaningful insights.

            </p>


            {/* Illustration */}

            <motion.div
              initial={{ opacity: 0, y: 25 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                delay: 0.2,
                duration: 0.8
              }}
              className="relative mt-8 w-full max-w-[590px]"
            >

              {/* Illustration ground */}

              <div className="absolute bottom-5 left-[8%] right-[8%] h-16 rounded-[50%] bg-[#E6F2F5]" />

              <motion.img
                src={familyIllustration}
                alt="Parent and child playing together"
                animate={{
                  y: [0, -5, 0]
                }}
                transition={{
                  duration: 5,
                  repeat: Infinity,
                  ease: "easeInOut"
                }}
                className="relative z-10 mx-auto w-full object-contain"
              />

            </motion.div>


            {/* Feature points */}

            <div className="mt-5 hidden gap-8 md:flex">

              <div className="flex items-center gap-2 text-sm font-semibold text-[#63738D]">

                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E7F5E8] text-[#65A96C]">
                  <Heart size={17} />
                </div>

                Family-centered

              </div>


              <div className="flex items-center gap-2 text-sm font-semibold text-[#63738D]">

                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#FFF2D4] text-[#D89E2B]">
                  <Puzzle size={17} />
                </div>

                Development-focused

              </div>

            </div>

          </motion.section>


          {/* RIGHT SIDE */}

          <motion.section
            initial={{ opacity: 0, x: 35 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{
              duration: 0.7,
              delay: 0.1
            }}
            className="flex justify-center lg:justify-end"
          >

            <div className="w-full max-w-[470px] rounded-[34px] border border-white bg-white p-8 shadow-[0_25px_70px_rgba(55,80,120,0.12)] sm:p-10">


              {/* Card icon */}

              <div className="mb-6 flex justify-center">

                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#EDF7FF]">

                  <div className="grid grid-cols-2 gap-1">

                    <span className="h-6 w-6 rounded-lg bg-[#9C83D8]" />

                    <span className="h-6 w-6 rounded-lg bg-[#F6C95B]" />

                    <span className="h-6 w-6 rounded-lg bg-[#70B7E8]" />

                    <span className="h-6 w-6 rounded-lg bg-[#7FC88A]" />

                  </div>

                </div>

              </div>


              {/* Heading */}

              <div className="text-center">

                <h2 className="font-[Poppins] text-3xl font-bold">
                  Welcome back!
                </h2>

                <p className="mt-2 text-sm leading-6 text-[#7A889E]">

                  Sign in to continue your child's
                  <br />

                   screening journey.

                </p>

              </div>


              {/* FORM */}

              <form
                onSubmit={handleLogin}
                className="mt-8 space-y-5"
              >


                {/* EMAIL */}

                <div>

                  <label className="mb-2 block text-sm font-bold text-[#354B70]">
                    Email address
                  </label>

                  <div className="relative">

                    <Mail
                      size={19}
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-[#7A9AC4]"
                    />

                    <input
                      type="email"
                      placeholder="Enter your email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="
                      h-14
                      w-full
                      rounded-2xl
                      border
                      border-[#DCE5F0]
                      bg-[#FAFCFF]
                      pl-12
                      pr-4
                      text-sm
                      text-[#243B67]
                      outline-none
                      transition
                      placeholder:text-[#A1ADBD]
                      focus:border-[#76A8E5]
                      focus:ring-4
                      focus:ring-[#EAF4FF]"
                    />

                  </div>

                </div>


                {/* PASSWORD */}

                <div>

                  <label className="mb-2 block text-sm font-bold text-[#354B70]">
                    Password
                  </label>

                  <div className="relative">

                    <Lock
                      size={19}
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-[#7A9AC4]"
                    />

                    <input
                      type={showPassword ? "text" : "password"}
                      placeholder="Enter your password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="
                      h-14
                      w-full
                      rounded-2xl
                      border
                      border-[#DCE5F0]
                      bg-[#FAFCFF]
                      pl-12
                      pr-12
                      text-sm
                      text-[#243B67]
                      outline-none
                      transition
                      placeholder:text-[#A1ADBD]
                      focus:border-[#76A8E5]
                      focus:ring-4
                      focus:ring-[#EAF4FF]"
                    />

                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-[#7890B0] transition hover:text-[#3E73B5]"
                    >

                      {showPassword ? (
                        <EyeOff size={19} />
                      ) : (
                        <Eye size={19} />
                      )}

                    </button>

                  </div>

                </div>


                {/* OPTIONS */}

                <div className="flex items-center justify-between text-sm">

                  <label className="flex cursor-pointer items-center gap-2 text-[#71809A]">

                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[#568FE0]"
                    />

                    Remember me

                  </label>


                  <button
                   type="button"
                   onClick={handleForgotPassword}
                   className="font-bold text-[#568FE0] hover:text-[#3D72B8]"
                 >
                    Forgot password?
                  </button>
                </div>


                {/* LOGIN */}
                {error && (
                  <div className="rounded-2xl bg-[#FFF1F1] px-4 py-3 text-center text-sm font-medium text-red-500">
                   {error}
                  </div>
                )}

                <motion.button
                  whileHover={{
                    scale: 1.015
                  }}
                  whileTap={{
                    scale: 0.98
                  }}
                  type="submit"
                  disabled={loading}
                  className="
                  flex
                  h-14
                  w-full
                  items-center
                  justify-center
                  gap-3
                  rounded-full
                  bg-[#4E8DE3]
                  text-base
                  font-bold
                  text-white
                  shadow-[0_10px_25px_rgba(78,141,227,0.25)]
                  transition
                  hover:bg-[#397CCF]"
                >

                  {loading ? "Signing in..." : "Let's get started"}

                  {!loading && <ArrowRight size={19} />}

                </motion.button>


                {/* DIVIDER */}

                <div className="flex items-center gap-4 py-1">

                  <div className="h-px flex-1 bg-[#E8EDF3]" />

                  <span className="text-xs font-medium text-[#9AA6B6]">
                    New to SPARK?
                  </span>

                  <div className="h-px flex-1 bg-[#E8EDF3]" />

                </div>


                {/* SIGN UP */}

                <button
                  type="button"
                  onClick={() => navigate("/signup")}
                  className="
                  h-14
                  w-full
                  rounded-full
                  border-2
                  border-[#BFE5C5]
                  bg-[#F2FBF3]
                  text-sm
                  font-bold
                  text-[#4D9760]
                  transition
                  hover:bg-[#E8F7EA]"
                >

                  Create an account

                </button>


              </form>

            </div>

          </motion.section>

        </main>


        {/* FOOTER */}

        <footer className="py-4 text-center text-xs font-medium text-[#98A4B5]">

          SPARK · Screening Program for Autism Risk in Kids

        </footer>

      </div>


      {/* ================= ABOUT MODAL ================= */}

      <Modal
        open={activeModal === "about"}
        onClose={() => setActiveModal(null)}
      >
        <p className="text-sm font-bold uppercase tracking-[0.12em] text-[#79A4E8]">
          About
        </p>

        <h3 className="mt-2 font-[Poppins] text-2xl font-bold text-[#243B67]">
          About SPARK
        </h3>

        <p className="mt-3 text-sm leading-6 text-[#71809A]">
          SPARK (Screening Program for Autism Risk in Kids) helps parents
          take a gentle, informed first step toward understanding their
          child's development — through a short questionnaire, a guided
          video activity, and a plain-language summary of what we observed.
        </p>

        <div className="mt-6 space-y-4">
          {ABOUT_POINTS.map((point, index) => (
            <div
              key={index}
              className="flex items-start gap-4 rounded-2xl border border-[#E4EAF1] bg-[#FAFCFE] px-5 py-4"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#568FE0] shadow-sm">
                {point.icon}
              </span>

              <div>
                <p className="text-sm font-bold text-[#344C72]">
                  {point.title}
                </p>
                <p className="mt-1 text-sm leading-6 text-[#8190A7]">
                  {point.text}
                </p>
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setActiveModal(null)}
          className="mt-7 flex w-full items-center justify-center rounded-full bg-[#4E8DE3] px-6 py-3.5 font-bold text-white transition hover:bg-[#397CCF]"
        >
          Got it
        </button>
      </Modal>


      {/* ================= HOW IT WORKS MODAL ================= */}

      <Modal
        open={activeModal === "how-it-works"}
        onClose={() => setActiveModal(null)}
      >
        <p className="text-sm font-bold uppercase tracking-[0.12em] text-[#79A4E8]">
          How it works
        </p>

        <h3 className="mt-2 font-[Poppins] text-2xl font-bold text-[#243B67]">
          Three simple steps
        </h3>

        <p className="mt-3 text-sm leading-6 text-[#71809A]">
          SPARK walks you and your child through a short, guided
          screening — no clinical experience needed.
        </p>

        <div className="mt-6 space-y-4">
          {HOW_IT_WORKS_STEPS.map((step, index) => (
            <div
              key={index}
              className="flex items-start gap-4 rounded-2xl border border-[#E4EAF1] bg-[#FAFCFE] px-5 py-4"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#568FE0] shadow-sm">
                {step.icon}
              </span>

              <div>
                <p className="text-sm font-bold text-[#344C72]">
                  {step.title}
                </p>
                <p className="mt-1 text-sm leading-6 text-[#8190A7]">
                  {step.text}
                </p>
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setActiveModal(null)}
          className="mt-7 flex w-full items-center justify-center rounded-full bg-[#4E8DE3] px-6 py-3.5 font-bold text-white transition hover:bg-[#397CCF]"
        >
          Got it
        </button>
      </Modal>


      {/* ================= HELP MODAL ================= */}

      <Modal
        open={activeModal === "help"}
        onClose={() => setActiveModal(null)}
      >
        <p className="text-sm font-bold uppercase tracking-[0.12em] text-[#79A4E8]">
          Help
        </p>

        <h3 className="mt-2 font-[Poppins] text-2xl font-bold text-[#243B67]">
          Frequently asked questions
        </h3>

        <div className="mt-6 space-y-5">
          {HELP_FAQS.map((item, index) => (
            <div key={index}>
              <p className="text-sm font-bold text-[#344C72]">{item.q}</p>
              <p className="mt-1 text-sm leading-6 text-[#8190A7]">
                {item.a}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-7 rounded-2xl bg-[#F4F8FD] px-5 py-4 text-center">
          <p className="text-sm font-semibold text-[#344C72]">
            Still need help?
          </p>

          <a
            href="mailto:support@spark-screening.com"
            className="mt-1 inline-block text-sm font-bold text-[#568FE0] hover:text-[#397CCF]"
          >
            support@spark-screening.com
          </a>
        </div>
      </Modal>

    </div>
  );
}

export default Welcome;