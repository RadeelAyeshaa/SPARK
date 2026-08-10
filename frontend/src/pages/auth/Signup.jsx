import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  UserRound,
  Check,
} from "lucide-react";

import { signUp } from "../../services/authService";
import AuthLayout from "../../components/layout/AuthLayout";

import familyIllustration from "../../assets/illustrations/welcome-family.png";

function Signup() {

  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);


  const handleSignup = async (event) => {

    event.preventDefault();

    setError("");
    setSuccess("");

    if (!email || !password || !confirmPassword) {
      setError("Please complete all fields.");
      return;
    }

    if (password.length < 6) {
      setError("Your password must be at least 6 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setLoading(true);

    try {

      const data = await signUp(email, password);

      if (data?.user && !data?.session) {

        setSuccess(
          "Your account has been created. Please check your email to verify your account."
        );

      } else {

        navigate("/dashboard");

      }

    } catch (err) {

      setError(err.message);

    } finally {

      setLoading(false);

    }

  };


  return (

    <AuthLayout

      title="Let's get started"

      highlight="together."

      description="Create your SPARK account and take the first step toward understanding your child's developmental journey."

      illustration={familyIllustration}

      showBackButton={true}

    >

      {/* CARD */}

      <div className="w-full max-w-[470px] rounded-[34px] border border-white bg-white p-8 shadow-[0_25px_70px_rgba(55,80,120,0.12)] sm:p-10">


        {/* ICON */}

        <div className="mb-6 flex justify-center">

          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#EEF5FF]">

            <UserRound
              size={34}
              strokeWidth={1.8}
              className="text-[#6E9BE5]"
            />

          </div>

        </div>


        {/* TITLE */}

        <div className="text-center">

          <h2 className="font-[Poppins] text-3xl font-bold text-[#243B67]">
            Create your account
          </h2>

          <p className="mt-2 text-sm leading-6 text-[#7A889E]">
            Join SPARK and take the first step
            <br />
            toward understanding your child.
          </p>

        </div>


        {/* FORM */}

        <form
          onSubmit={handleSignup}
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
                className="h-14 w-full rounded-2xl border border-[#DCE5F0] bg-[#FAFCFF] pl-12 pr-4 text-sm text-[#243B67] outline-none transition placeholder:text-[#A1ADBD] focus:border-[#76A8E5] focus:ring-4 focus:ring-[#EAF4FF]"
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
                placeholder="Create a password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-14 w-full rounded-2xl border border-[#DCE5F0] bg-[#FAFCFF] pl-12 pr-12 text-sm text-[#243B67] outline-none transition placeholder:text-[#A1ADBD] focus:border-[#76A8E5] focus:ring-4 focus:ring-[#EAF4FF]"
              />

              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-[#7890B0]"
              >

                {showPassword
                  ? <EyeOff size={19} />
                  : <Eye size={19} />
                }

              </button>

            </div>

          </div>


          {/* CONFIRM PASSWORD */}

          <div>

            <label className="mb-2 block text-sm font-bold text-[#354B70]">
              Confirm password
            </label>

            <div className="relative">

              <Lock
                size={19}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-[#7A9AC4]"
              />

              <input
                type={showConfirmPassword ? "text" : "password"}
                placeholder="Confirm your password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="h-14 w-full rounded-2xl border border-[#DCE5F0] bg-[#FAFCFF] pl-12 pr-12 text-sm text-[#243B67] outline-none transition placeholder:text-[#A1ADBD] focus:border-[#76A8E5] focus:ring-4 focus:ring-[#EAF4FF]"
              />

              <button
                type="button"
                onClick={() =>
                  setShowConfirmPassword(!showConfirmPassword)
                }
                className="absolute right-4 top-1/2 -translate-y-1/2 text-[#7890B0]"
              >

                {showConfirmPassword
                  ? <EyeOff size={19} />
                  : <Eye size={19} />
                }

              </button>

            </div>

          </div>


          {/* REQUIREMENT */}

          <div className="flex items-center gap-2 text-xs text-[#8492A7]">

            <Check
              size={15}
              className="text-[#68A974]"
            />

            Password must contain at least 6 characters.

          </div>


          {/* ERROR */}

          {error && (

            <div className="rounded-2xl bg-[#FFF1F1] px-4 py-3 text-center text-sm font-medium text-red-500">

              {error}

            </div>

          )}


          {/* SUCCESS */}

          {success && (

            <div className="rounded-2xl bg-[#EFF9F0] px-4 py-3 text-center text-sm font-medium text-[#4D9760]">

              {success}

            </div>

          )}


          {/* BUTTON */}

          <motion.button
            whileHover={!loading ? { scale: 1.015 } : {}}
            whileTap={!loading ? { scale: 0.98 } : {}}
            type="submit"
            disabled={loading}
            className="flex h-14 w-full items-center justify-center gap-3 rounded-full bg-[#4E8DE3] text-base font-bold text-white shadow-[0_10px_25px_rgba(78,141,227,0.25)] transition hover:bg-[#397CCF] disabled:cursor-not-allowed disabled:opacity-60"
          >

            {loading
              ? "Creating account..."
              : "Create my account"
            }

            {!loading && <ArrowRight size={19} />}

          </motion.button>


          {/* LOGIN */}

          <div className="text-center text-sm text-[#7A889E]">

            Already have an account?

            <button
              type="button"
              onClick={() => navigate("/")}
              className="ml-1 font-bold text-[#568FE0] hover:text-[#3D72B8]"
            >
              Sign in
            </button>

          </div>

        </form>

      </div>

    </AuthLayout>

  );
}

export default Signup;