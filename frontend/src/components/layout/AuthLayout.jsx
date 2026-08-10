import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";

function AuthLayout({
  children,
  title,
  highlight,
  description,
  illustration,
  showBackButton = false,
}) {
  const navigate = useNavigate();

  return (
    <main className="min-h-screen overflow-hidden bg-[#FFFDF7]">

      {/* Soft decorative background */}

      <div className="pointer-events-none absolute -left-32 -top-32 h-80 w-80 rounded-full bg-[#FFF0B8]" />

      <div className="pointer-events-none absolute right-[-120px] top-20 h-80 w-80 rounded-full bg-[#DFF2FA]" />

      <div className="pointer-events-none absolute bottom-[-180px] left-[-100px] h-96 w-96 rounded-full bg-[#E4F1D5]" />


      <div className="relative mx-auto flex min-h-screen max-w-[1400px] flex-col px-6 py-7 lg:px-12">

        {/* HEADER */}

        <header className="flex items-center justify-between">

          <button
            onClick={() => navigate("/")}
            className="flex items-center gap-3"
          >

            <div className="grid h-12 w-12 grid-cols-2 gap-1 rounded-2xl bg-white p-2 shadow-sm">

              <div className="rounded-lg bg-[#9C83D8]" />
              <div className="rounded-lg bg-[#F6C95B]" />
              <div className="rounded-lg bg-[#70B7E8]" />
              <div className="rounded-lg bg-[#7FC88A]" />

            </div>


            <div className="text-left">

              <h1 className="font-[Poppins] text-2xl font-bold tracking-tight text-[#243B67]">
                SPARK
              </h1>

              <p className="text-xs font-medium text-[#8190A7]">
                Screening Program for Autism Risk in Kids
              </p>

            </div>

          </button>


          {showBackButton && (
            <button
              onClick={() => navigate("/")}
              className="rounded-full px-4 py-2 text-sm font-bold text-[#66809F] transition hover:bg-white hover:text-[#397CCF]"
            >
              Back to login
            </button>
          )}

        </header>


        {/* MAIN */}

        <section className="grid flex-1 items-center gap-10 py-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">


          {/* LEFT */}

          <motion.div
            initial={{ opacity: 0, x: -25 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6 }}
            className="hidden lg:block"
          >

            <div className="max-w-xl">

              <h2 className="font-[Poppins] text-5xl font-bold leading-[1.12] text-[#243B67]">

                {title}

                <span className="block text-[#6E9BE5]">
                  {highlight}
                </span>

              </h2>


              <p className="mt-5 max-w-lg text-base leading-7 text-[#71809A]">
                {description}
              </p>

            </div>


            {illustration && (
              <motion.img
                src={illustration}
                alt=""
                animate={{ y: [0, -5, 0] }}
                transition={{
                  duration: 5,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                className="mt-6 w-full max-w-[560px] object-contain"
              />
            )}

          </motion.div>


          {/* RIGHT */}

          <motion.div
            initial={{ opacity: 0, x: 25 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6 }}
            className="flex justify-center"
          >

            {children}

          </motion.div>

        </section>


        {/* FOOTER */}

        <footer className="py-4 text-center text-xs font-medium text-[#98A4B5]">
          SPARK · Screening Program for Autism Risk in Kids
        </footer>

      </div>

    </main>
  );
}

export default AuthLayout;