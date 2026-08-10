import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  LogOut,
  Plus,
  UserRound,
  CalendarDays,
  Loader2,
} from "lucide-react";

import { supabase } from "../../services/supabaseClient";


function Dashboard() {

  const navigate = useNavigate();

  const [children, setChildren] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");


  // --------------------------------
  // Fetch current user's children
  // --------------------------------

  useEffect(() => {

    const fetchChildren = async () => {

      setLoading(true);
      setError("");

      try {

        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (userError) {
          throw userError;
        }

        if (!user) {
          navigate("/");
          return;
        }


        const {
          data,
          error: childrenError,
        } = await supabase
          .from("children")
          .select("*")
          .eq("user_id", user.id)
          .order("date_of_birth", {
            ascending: false,
          });


        if (childrenError) {
          throw childrenError;
        }


        setChildren(data || []);

      } catch (err) {

        setError(err.message);

      } finally {

        setLoading(false);

      }

    };


    fetchChildren();

  }, [navigate]);




  // --------------------------------
  // Calculate age
  // --------------------------------

  const calculateAge = (dob) => {

    const birthDate = new Date(dob);
    const today = new Date();

    let age =
      today.getFullYear() -
      birthDate.getFullYear();

    const monthDifference =
      today.getMonth() -
      birthDate.getMonth();

    if (
      monthDifference < 0 ||
      (
        monthDifference === 0 &&
        today.getDate() < birthDate.getDate()
      )
    ) {
      age--;
    }

    return age;

  };


  // --------------------------------
  // Format date
  // --------------------------------

  const formatDate = (date) => {

    return new Date(date).toLocaleDateString(
      "en-US",
      {
        month: "long",
        day: "numeric",
        year: "numeric",
      }
    );

  };


  return (

    <main className="min-h-screen bg-[#FFFDF7]">

      


      {/* CONTENT */}

      <section className="mx-auto max-w-6xl px-6 py-12 lg:px-10">


        {/* WELCOME */}

        <div className="mb-10">

          <p className="mb-2 text-sm font-bold text-[#6E9BE5]">
            Your SPARK dashboard
          </p>

          <h2 className="font-[Poppins] text-4xl font-bold text-[#243B67]">
            Welcome back.
          </h2>

          <p className="mt-3 max-w-xl text-base leading-7 text-[#71809A]">
            Manage your child's profile and continue their
            developmental screening journey.
          </p>

        </div>


        {/* CHILD SECTION */}

        <div className="rounded-[30px] border border-[#EDF1F6] bg-white p-7 shadow-[0_20px_60px_rgba(55,80,120,0.07)] lg:p-9">


          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">

            <div>

              <h3 className="font-[Poppins] text-xl font-bold text-[#243B67]">
                Your children
              </h3>

              <p className="mt-1 text-sm text-[#8190A7]">
                {children.length > 0
                  ? "Select a child to continue their screening journey."
                  : "Add a child to begin a screening."
                }
              </p>

            </div>


            <button
              onClick={() => navigate("/children/add")}
              className="flex items-center justify-center gap-2 rounded-full bg-[#4E8DE3] px-5 py-3 text-sm font-bold text-white shadow-[0_8px_20px_rgba(78,141,227,0.20)] transition hover:bg-[#397CCF]"
            >

              <Plus size={18} />

              Add child

            </button>

          </div>


          {/* LOADING */}

          {loading && (

            <div className="flex flex-col items-center justify-center py-16">

              <Loader2
                size={28}
                className="animate-spin text-[#6E9BE5]"
              />

              <p className="mt-4 text-sm text-[#8190A7]">
                Loading child profiles...
              </p>

            </div>

          )}


          {/* ERROR */}

          {!loading && error && (

            <div className="mt-8 rounded-[24px] bg-[#FFF1F1] px-6 py-8 text-center">

              <p className="text-sm font-medium text-red-500">
                {error}
              </p>

            </div>

          )}


          {/* CHILDREN */}

          {!loading && !error && children.length > 0 && (

            <div className="mt-8 grid gap-5 md:grid-cols-2">

              {children.map((child) => (

                <div
                  key={child.child_id}
                  className="group rounded-[24px] border border-[#E8EEF5] bg-[#FAFCFF] p-6 transition hover:-translate-y-1 hover:border-[#CFE0F3] hover:shadow-[0_15px_35px_rgba(55,80,120,0.08)]"
                >

                  <div className="flex items-start justify-between">

                    <div className="flex items-center gap-4">

                      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#EAF3FC]">

                        <UserRound
                          size={25}
                          strokeWidth={1.8}
                          className="text-[#6E9BE5]"
                        />

                      </div>


                      <div>

                        <h4 className="font-[Poppins] text-lg font-bold text-[#344C72]">
                          {child.name}
                        </h4>

                        <p className="text-sm text-[#8190A7]">
                          Age {calculateAge(child.date_of_birth)}
                        </p>

                      </div>

                    </div>

                  </div>


                  <div className="mt-6 flex items-center gap-2 text-xs text-[#8190A7]">

                    <CalendarDays size={15} />

                    Born {formatDate(child.date_of_birth)}

                  </div>


                  <button
                    onClick={() =>
                     navigate(`/screening/${child.child_id}`)
                    }
                    className="mt-6 flex items-center gap-2 text-sm font-bold text-[#568FE0] transition hover:text-[#397CCF]"
              >
                    Start screening

                    <ArrowRight
                      size={17}
                      className="transition group-hover:translate-x-1"
                    />
                  </button>

                </div>

              ))}

            </div>

          )}

     

          {/* EMPTY STATE */}

          {!loading && !error && children.length === 0 && (

            <div className="mt-8 rounded-[24px] bg-[#F8FBFE] px-6 py-12 text-center">

              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#EAF3FC]">

                <UserRound
                  size={28}
                  strokeWidth={1.8}
                  className="text-[#6E9BE5]"
                />

              </div>


              <h4 className="mt-5 font-[Poppins] text-lg font-bold text-[#344C72]">
                No child profiles yet
              </h4>

              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#8190A7]">
                Add your child's information to create their
                SPARK profile and begin the screening process.
              </p>


              <button
                onClick={() => navigate("/children/add")}
                className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-[#568FE0] hover:text-[#397CCF]"
              >

                Add a child

                <ArrowRight size={17} />

              </button>

            </div>

          )}

        </div>


        {/* FOOTER */}

        <footer className="mt-10 text-center text-xs font-medium text-[#98A4B5]">
          SPARK · Screening Program for Autism Risk in Kids
        </footer>

      </section>

    </main>

  );

}

export default Dashboard;