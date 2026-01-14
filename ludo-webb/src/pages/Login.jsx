import { useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { Eye, EyeOff } from "lucide-react";

const BASE_URL = import.meta.env.VITE_API_URL || "http://192.168.1.5";

function Login() {
  const [username, setusername] = useState("");
  const [password, setpassword] = useState("");
  const [message, setMessage] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username || !password) {
      setMessage("Please enter both username and password");
      return;
    }
    try {
      const { data, status } = await axios.post(
        `${BASE_URL}/api/auth/login`,

        { userId: username, password }
      );

      // axios throws on non-2xx, so this check isn't needed, but harmless:
      if (status !== 200) throw new Error("Login failed");

      const { token, user, currentBoard } = data;

      localStorage.setItem("token", token);
      localStorage.setItem("user", JSON.stringify(user));
      localStorage.setItem("currentBoard", JSON.stringify(currentBoard));

      // Dispatch custom event to notify components of user update
      window.dispatchEvent(new CustomEvent("userUpdated"));

      // toast.success("Login successful!", { id: "loginSuccess" });
      setMessage("Login successful");
      navigate("/home");
    } catch (error) {
      toast.error("Login failed", { id: "loginError" });
      console.error("Login error:", error);
      setMessage("Invalid username or password");
    }
  };

  return (
    <div
      className="fixed inset-0 bg-center bg-no-repeat bg-cover overflow-hidden flex flex-col items-center justify-center gap-23"
      style={{ backgroundImage: "url('/newAssets/bgMain.png')" }}
    >
      <img
        src="/newAssets/LUDO_PNG_LOGOO.png"
        alt="logo"
        className="w-52 mt-[-5px] ml-6"
      />
      <div className="relative w-[89%] max-w-md z-10">
        <div
          className="
    relative
    bg-gradient-to-br
    from-[#6600cc]
    via-[#9966ff]
    to-[#6633ff]
    backdrop-blur-xl
    rounded-[28px]
    p-10
    border border-white/20
 
  "
        >
          {message && (
            <p
              className={`text-center mb-4 text-sm font-medium ${
                message.includes("successful")
                  ? "text-green-200"
                  : "text-red-200"
              }`}
            >
              {message}
            </p>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Username Input */}
            <div>
              <input
                type="text"
                placeholder="Username"
                value={username}
                onChange={(e) => setusername(e.target.value)}
                className="w-full px-6 py-4 bg-white/20 backdrop-blur-md border border-white/30 rounded-2xl text-white placeholder-white/60 focus:outline-none focus:ring-2 focus:ring-white/50 transition-all text-lg"
              />
            </div>

            {/* Password Input */}
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                placeholder="Password"
                value={password}
                onChange={(e) => setpassword(e.target.value)}
                className="w-full px-6 py-4 bg-white/20 backdrop-blur-md border border-white/30 rounded-2xl text-white placeholder-white/60 focus:outline-none focus:ring-2 focus:ring-white/50 transition-all text-lg pr-12"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-white/80 hover:text-white transition"
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>

            {/* Login Button */}
            <button
              type="submit"
              className="w-full max-w-[150px] ml-12 bg-gradient-to-r from-[#1e3a5f] to-[#2a4a6f] text-white py-2 rounded-[10px] font-semibold text-lg hover:from-[#2a4a6f] hover:to-[#1e3a5f] transition-all shadow-lg hover:shadow-xl active:scale-[0.98]"
            >
              Login
            </button>
          </form>
        </div>
        <img
          src="/newAssets/Board.png"
          alt=""
          className="relative bottom-10 z-[-10] w-80 left-1"
        />
      </div>
    </div>
  );
}

export default Login;
