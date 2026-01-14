
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import CustomDropdown from "../utils/CustomDropdown";
import { TbSquareChevronsDownFilled } from "react-icons/tb";

const BASE_URL = import.meta.env.VITE_API_URL || "http://192.168.0.102:4500";

const specialityOptions = [
  { key: "Anesthesiology", value: "Anesthesiology" },
  { key: "Cardiology", value: "Cardiology" },
  { key: "Critical Care", value: "Critical Care" },
  { key: "Dermatology", value: "Dermatology" },
  { key: "Diabetes", value: "Diabetes" },
  { key: "Emergency Medicine", value: "Emergency Medicine" },
  { key: "Endocrinology", value: "Endocrinology" },
  { key: "Gastroenterology", value: "Gastroenterology" },
  { key: "General Practice", value: "General Practice" },
  { key: "Gynecology", value: "Gynecology" },
  { key: "Hematology", value: "Hematology" },
  { key: "Internal Medicine", value: "Internal Medicine" },
  { key: "Multispeciality", value: "Multispeciality" },
  { key: "Nephrology", value: "Nephrology" },
  { key: "Neurology", value: "Neurology" },
  { key: "Obstetrics", value: "Obstetrics" },
  { key: "Oncology", value: "Oncology" },
  { key: "Ophthalmology", value: "Ophthalmology" },
  { key: "Orthopedics", value: "Orthopedics" },
  { key: "Otolaryngology", value: "Otolaryngology" },
  { key: "Pediatrics", value: "Pediatrics" },
  { key: "Pulmonology", value: "Pulmonology" },
  { key: "Rheumatology", value: "Rheumatology" },
  { key: "Surgery", value: "Surgery" },
  { key: "Urology", value: "Urology" },
];

// Brand-specific prescription limits
const BRAND_PRESCRIPTION_LIMITS = {
  "Brand A": 6,
  "Brand B": 3,
  "Brand C": 2,
};

// Common fields that are shared across all activity types
const COMMON_FIELDS = [
  { fieldName: "drName", type: "string", required: true },
  { fieldName: "scCode", type: "string", required: true },
  { fieldName: "speciality", type: "string", required: false },
  { fieldName: "mobNo", type: "string", required: false },
];

const Upload = () => {
  const [user] = useState(() => {
    try {
      const stored =
        typeof globalThis.window !== "undefined"
          ? globalThis.localStorage.getItem("user")
          : null;
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const [token] = useState(() => {
    try {
      return typeof globalThis.window !== "undefined"
        ? globalThis.localStorage.getItem("token")
        : null;
    } catch {
      return null;
    }
  });

  const [activityTypes, setActivityTypes] = useState([]);
  const [fetchingActivityTypes, setFetchingActivityTypes] = useState(false);
  const [selectedActivityType, setSelectedActivityType] = useState(null);
  const [values, setValues] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [brandOptions, setBrandOptions] = useState([]);
  const [fetchingBrands, setFetchingBrands] = useState(false);
  const [campOptions, setCampOptions] = useState([]);
  const [fetchingCamps, setFetchingCamps] = useState(false);
  const [selectedBrand, setSelectedBrand] = useState(null);
  const [selectedCamp, setSelectedCamp] = useState(null);
  const fileInputRef = useRef(null);

  // New state for prescription handling
  const [numRxns, setNumRxns] = useState("");
  const [prescriptionFiles, setPrescriptionFiles] = useState([]);
  const [prescriptionPreviews, setPrescriptionPreviews] = useState([]);
  const prescriptionFileRefs = useRef([]);

  // Modal state for success/error messages
  const [successModal, setSuccessModal] = useState(null);
  const [errorModal, setErrorModal] = useState(null);

  // Get prescription limit based on selected brand
  const getPrescriptionLimit = () => {
    if (!selectedBrand) return 1;
    const brandName = selectedBrand.name;
    return BRAND_PRESCRIPTION_LIMITS[brandName] || 1;
  };

  // Get options for No. Rxns dropdown based on brand
  const getRxnOptions = () => {
    const limit = getPrescriptionLimit();
    const options = [];
    for (let i = 1; i <= limit; i++) {
      options.push({ value: String(i), label: String(i) });
    }
    return options;
  };

  // Check if activity type is prescription
  const isPrescriptionActivity = () => {
    return selectedActivityType?.typeName?.toLowerCase() === "prescription";
  };

  // Initialize form values based on selected activity type
  const initializeFormValues = (activityType) => {
    if (!activityType) return {};

    const initialValues = {
      uploadImage: null,
      drName: "",
      scCode: "",
      speciality: "",
      mobNo: "",
    };

    // Add activity-specific fields
    if (
      activityType.activitySpecificFields &&
      Array.isArray(activityType.activitySpecificFields)
    ) {
      activityType.activitySpecificFields.forEach((field) => {
        if (field.type === "number") {
          initialValues[field.fieldName] = "";
        } else {
          initialValues[field.fieldName] = "";
        }
      });
    }

    return initialValues;
  };

  // Fetch activity types
  useEffect(() => {
    let cancelled = false;

    const fetchActivityTypes = async () => {
      if (!token) return;
      try {
        setFetchingActivityTypes(true);
        const { data } = await axios.get(
          `${BASE_URL}/api/mr/activity-types?isActive=true`,
          {
            headers: {
              Authorization: token ? `Bearer ${token}` : undefined,
            },
          }
        );

        if (!cancelled) {
          const extracted =
            data?.data?.activityTypes || data?.activityTypes || [];
          setActivityTypes(extracted);

          // Set first activity type as default if available
          if (extracted.length > 0 && !selectedActivityType) {
            const firstType = extracted[0];
            setSelectedActivityType(firstType);
            setValues(initializeFormValues(firstType));
          }
        }
      } catch (error) {
        console.error("Failed to fetch activity types:", error);
        if (!cancelled) {
          toast.error("Unable to load activity types. Please try again later.");
          setActivityTypes([]);
        }
      } finally {
        if (!cancelled) setFetchingActivityTypes(false);
      }
    };

    fetchActivityTypes();

    return () => {
      cancelled = true;
    };
  }, [token]);

  // Reset form when activity type changes
  useEffect(() => {
    if (selectedActivityType) {
      setValues(initializeFormValues(selectedActivityType));
      setSelectedBrand(null);
      setSelectedCamp(null);
      setNumRxns("");
      setPrescriptionFiles([]);
      setPrescriptionPreviews([]);
      prescriptionFileRefs.current = [];
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }, [selectedActivityType]);

  // Cleanup preview URLs on unmount
  useEffect(() => {
    return () => {
      prescriptionPreviews.forEach((preview) => {
        if (preview) URL.revokeObjectURL(preview);
      });
    };
  }, [prescriptionPreviews]);

  // Fetch brands
  useEffect(() => {
    let cancelled = false;

    const normalizeBrands = (rawList) => {
      if (!Array.isArray(rawList)) return [];

      return rawList
        .map((item) => {
          if (!item) return null;
          if (typeof item === "string") {
            return { id: item, name: item, defaultRxnDuration: "" };
          }

          if (typeof item === "object") {
            const id =
              item.id ?? item.brandCode ?? item.brandId ?? item.brandName;
            const label = item.brandName ?? item.name ?? item.displayName ?? id;
            const defaultRxnDuration =
              item.defaultRxnDuration ?? item.defaultFactor ?? "";
            const countType = item.countType ?? null;
            const unitFactor = item.unitFactor ?? null;
            const valueFactor = item.valueFactor ?? null;
            // Handle points - it can be a number (including 0) or null/undefined
            const points = item.points !== undefined && item.points !== null 
              ? (typeof item.points === 'number' ? String(item.points) : String(item.points))
              : null;

            if (!id || !label) return null;
            return {
              id: String(id),
              name: String(label),
              defaultRxnDuration:
                defaultRxnDuration !== undefined && defaultRxnDuration !== null
                  ? String(defaultRxnDuration)
                  : "",
              countType: countType ? String(countType).toLowerCase() : null,
              unitFactor:
                unitFactor !== undefined && unitFactor !== null
                  ? String(unitFactor)
                  : null,
              valueFactor:
                valueFactor !== undefined && valueFactor !== null
                  ? String(valueFactor)
                  : null,
              points: points, // Always include points field, even if null
            };
          }

          return null;
        })
        .filter(Boolean);
    };

    const extractArray = (payload) => {
      if (Array.isArray(payload)) return payload;
      if (!payload || typeof payload !== "object") return [];
      if (Array.isArray(payload.brands)) return payload.brands;
      if (Array.isArray(payload.data)) return payload.data;
      if (payload.data) return extractArray(payload.data);
      return [];
    };

    const fetchBrands = async () => {
      if (!token) return;
      try {
        setFetchingBrands(true);
        const { data } = await axios.get(`${BASE_URL}/api/mr/brands`, {
          headers: {
            Authorization: token ? `Bearer ${token}` : undefined,
          },
        });

        if (!cancelled) {
          const normalized = normalizeBrands(extractArray(data));
          setBrandOptions(normalized);
        }
      } catch (error) {
        console.error("Failed to fetch brands:", error);
        if (!cancelled) {
          toast.error("Unable to load brand list. Please try again later.");
          setBrandOptions([]);
        }
      } finally {
        if (!cancelled) setFetchingBrands(false);
      }
    };

    fetchBrands();

    return () => {
      cancelled = true;
    };
  }, [token]);

  // Fetch camps
  useEffect(() => {
    let cancelled = false;

    const normalizeCamps = (rawList) => {
      if (!Array.isArray(rawList)) return [];

      return rawList
        .map((item) => {
          if (!item) return null;
          if (typeof item === "string") {
            return { id: item, name: item, defaultFactor: "" };
          }

          if (typeof item === "object") {
            const id = item.id ?? item.campId ?? item.campName;
            const label = item.campName ?? item.name ?? item.displayName ?? id;
            const defaultFactor =
              item.defaultFactor ?? item.campDefaultFactor ?? "";

            if (!id || !label) return null;
            return {
              id: String(id),
              name: String(label),
              defaultFactor:
                defaultFactor !== undefined && defaultFactor !== null
                  ? String(defaultFactor)
                  : "",
            };
          }

          return null;
        })
        .filter(Boolean);
    };

    const extractArray = (payload) => {
      if (Array.isArray(payload)) return payload;
      if (!payload || typeof payload !== "object") return [];
      if (Array.isArray(payload.camps)) return payload.camps;
      if (Array.isArray(payload.data)) return payload.data;
      if (payload.data) return extractArray(payload.data);
      return [];
    };

    const fetchCamps = async () => {
      // Check if activitySpecificFields contains "campName" field
      const hasCampNameField =
        selectedActivityType?.activitySpecificFields?.some(
          (field) => field.fieldName === "campName"
        );
      if (!token || !selectedActivityType || !hasCampNameField) return;
      try {
        setFetchingCamps(true);
        const { data } = await axios.get(`${BASE_URL}/api/mr/camps`, {
          headers: {
            Authorization: token ? `Bearer ${token}` : undefined,
          },
        });

        if (!cancelled) {
          const normalized = normalizeCamps(extractArray(data));
          setCampOptions(normalized);
        }
      } catch (error) {
        console.error("Failed to fetch camps:", error);
        if (!cancelled) {
          toast.error("Unable to load camp list. Please try again later.");
          setCampOptions([]);
        }
      } finally {
        if (!cancelled) setFetchingCamps(false);
      }
    };

    fetchCamps();

    return () => {
      cancelled = true;
    };
  }, [token, selectedActivityType]);

  const handleActivityTypeChange = (event) => {
    const activityTypeId = event.target.value;
    const activityType = activityTypes.find((at) => at.id === activityTypeId);
    setSelectedActivityType(activityType || null);
  };

  const handleChange = (event) => {
    const { name, value, files } = event.target;
    setValues((prev) => {
      if (name === "brandName") {
        const brand = brandOptions.find((option) => option.id === value);

        if (brand) {
          setSelectedBrand(brand);
          // Reset prescription related state when brand changes
          setNumRxns("");
          setPrescriptionFiles([]);
          setPrescriptionPreviews([]);
          prescriptionFileRefs.current = [];

          const updatedValues = {
            ...prev,
            brandName: brand.name,
            brandId: brand.id,
            defaultRxnDuration: brand.defaultRxnDuration,
          };

          // Reset fields based on brand's countType
          if (brand.countType === "unit") {
            updatedValues.allValue = "";
          } else if (brand.countType === "value") {
            updatedValues.noOfUnits = "";
          } else {
            updatedValues.noOfUnits = "";
            updatedValues.allValue = "";
          }

          return updatedValues;
        }

        setSelectedBrand(null);
        setNumRxns("");
        setPrescriptionFiles([]);
        setPrescriptionPreviews([]);
        prescriptionFileRefs.current = [];
        return {
          ...prev,
          brandName: "",
          brandId: "",
          defaultRxnDuration: "",
          noOfUnits: "",
          allValue: "",
        };
      }

      if (name === "campName") {
        const camp = campOptions.find((option) => option.id === value);

        if (camp) {
          setSelectedCamp(camp);
          return {
            ...prev,
            campName: camp.name,
            campId: camp.id,
            defaultFactor: camp.defaultFactor || "",
          };
        }

        setSelectedCamp(null);
        return {
          ...prev,
          campName: "",
          campId: "",
          defaultFactor: "",
        };
      }

      // Validate image file type for uploadImage
      if (name === "uploadImage" && files && files[0]) {
        const file = files[0];
        const fileName = file.name.toLowerCase();
        const fileType = file.type.toLowerCase();

        const isJpeg =
          fileType === "image/jpeg" ||
          fileType === "image/jpg" ||
          fileName.endsWith(".jpg") ||
          fileName.endsWith(".jpeg");

        if (!isJpeg) {
          toast.error("Please upload only JPG or JPEG format images.");
          if (fileInputRef.current) {
            fileInputRef.current.value = "";
          }
          return prev;
        }
      }

      return {
        ...prev,
        [name]: files ? files[0] ?? null : value,
      };
    });
  };

  // Handle number of prescriptions selection
  const handleNumRxnsChange = (value) => {
    const count = parseInt(value);
    setNumRxns(value);

    // Clean up old preview URLs
    prescriptionPreviews.forEach((preview) => {
      if (preview) URL.revokeObjectURL(preview);
    });

    // Initialize arrays with the selected count
    setPrescriptionFiles(new Array(count).fill(null));
    setPrescriptionPreviews(new Array(count).fill(null));
    prescriptionFileRefs.current = new Array(count).fill(null);
  };

  // Handle prescription file change with preview
  const handlePrescriptionFileChange = (index, event) => {
    const file = event.target.files[0];

    if (file) {
      const fileName = file.name.toLowerCase();
      const fileType = file.type.toLowerCase();

      const isJpeg =
        fileType === "image/jpeg" ||
        fileType === "image/jpg" ||
        fileName.endsWith(".jpg") ||
        fileName.endsWith(".jpeg");

      if (!isJpeg) {
        toast.error("Please upload only JPG or JPEG format images.");
        if (prescriptionFileRefs.current[index]) {
          prescriptionFileRefs.current[index].value = "";
        }
        return;
      }

      // Update file
      const newFiles = [...prescriptionFiles];
      newFiles[index] = file;
      setPrescriptionFiles(newFiles);

      // Create preview URL
      const newPreviews = [...prescriptionPreviews];
      if (newPreviews[index]) {
        URL.revokeObjectURL(newPreviews[index]);
      }
      newPreviews[index] = URL.createObjectURL(file);
      setPrescriptionPreviews(newPreviews);
    }
  };

  // Clear prescription file
  const clearPrescriptionFile = (index) => {
    const newFiles = [...prescriptionFiles];
    newFiles[index] = null;
    setPrescriptionFiles(newFiles);

    const newPreviews = [...prescriptionPreviews];
    if (newPreviews[index]) {
      URL.revokeObjectURL(newPreviews[index]);
    }
    newPreviews[index] = null;
    setPrescriptionPreviews(newPreviews);

    if (prescriptionFileRefs.current[index]) {
      prescriptionFileRefs.current[index].value = "";
    }
  };

  // Get all fields (common + activity-specific) for the selected activity type
  const getAllFields = () => {
    if (!selectedActivityType) return COMMON_FIELDS;
    console.log("common fields:", COMMON_FIELDS);
    const activityFields = selectedActivityType.activitySpecificFields || [];
    console.log("activity fields:", activityFields);
    return [...COMMON_FIELDS, ...activityFields];
  };

  // Render form field based on field definition
  // Render form field based on field definition
  const renderField = (field) => {
    const fieldValue = values[field.fieldName] || "";
    const isRequired = field.required;

    // Skip rxnDuration - it's automatically mapped to brand's defaultRxnDuration (shown as Default Factor)
    if (field.fieldName === "rxnDuration") {
      return null;
    }

    // Handle noRxns field specially for prescription activity
    if (field.fieldName === "noRxns" && isPrescriptionActivity()) {
      // Only show after brand is selected
      if (!selectedBrand) {
        return null;
      }
      console.log("selectedBrand",selectedBrand)

      // Calculate the facevalue result
      // const facevalue = values.defaultRxnDuration ? Number(values.defaultRxnDuration) : 0;
      const brandpoint = selectedBrand?.points ? Number(selectedBrand.points) : 0;
      const noRxns = numRxns ? Number(numRxns) : 0;
      const calculatedFacevalue = brandpoint * noRxns;

      return (
        <div key={field.fieldName} className="sm:col-span-2 lg:col-span-3">
          <label className="text-[11px] font-semibold tracking-wide text-slate-200 capitalize mb-1 block">
            No. Rxns {isRequired && <span className="text-rose-500">*</span>}
          </label>
          <CustomDropdown
            value={numRxns}
            onChange={(value) => {
              // Update the form values
              setValues({
                ...values,
                noRxns: value,
              });
              // Also trigger the prescription files setup
              handleNumRxnsChange(value);
            }}
            options={getRxnOptions()}
            placeholder="Select"
            showPlaceholderOption={false}
            className="w-full bg-gradient-to-r from-[#5368de] to-[#4ca39c] text-slate-300"
          />
          {/* Visible message after selecting no.rxns */}
          {numRxns && selectedBrand && selectedBrand.points !== null && selectedBrand.points !== undefined && values.defaultRxnDuration && calculatedFacevalue > 0 && (
            <div className="mt-2 p-2 rounded-xl 
  bg-gradient-to-r 
  from-[#6600cc]/30 via-[#9966ff]/30 to-[#6633ff]/30 border-2 border-[#ffffff]/60 shadow-xl"
>
  <p className="text-[14px] font-bold text-white text-center leading-tight drop-shadow-lg">
    You are requesting for dice with face value {calculatedFacevalue}
  </p>
</div>
          )}

{/* <div className="mt-2 p-2 rounded-xl bg-gradient-to-r from-yellow-400/30 via-orange-400/30 to-yellow-400/30 border-2 border-yellow-300/70 shadow-xl"> 
<p className="text-[14px] font-bold text-white text-center leading-tight drop-shadow-lg"> 
  You are requesting for dice with face value {calculatedFacevalue}
   </p> 
   </div> */}

        </div>
      );
    }

    // Dynamic brand selection - check if field is brandName
    if (field.fieldName === "brandName") {
      return (
        <div key={field.fieldName}>
          <CustomDropdown
            style={{ width: "100%", height: "35px" }}
            value={values.brandId || ""}
            onChange={(value) => {
              const brand = brandOptions.find((option) => option.id === value);
              if (brand) {
                setSelectedBrand(brand);
                setNumRxns("");
                setPrescriptionFiles([]);
                setPrescriptionPreviews([]);
                prescriptionFileRefs.current = [];

                const updatedValues = {
                  ...values,
                  brandName: brand.name,
                  brandId: brand.id,
                  defaultRxnDuration: brand.defaultRxnDuration,
                  noRxns: "", // Reset noRxns when brand changes
                };
                if (brand.countType === "unit") {
                  updatedValues.allValue = "";
                } else if (brand.countType === "value") {
                  updatedValues.noOfUnits = "";
                } else {
                  updatedValues.noOfUnits = "";
                  updatedValues.allValue = "";
                }
                setValues(updatedValues);
              } else {
                setSelectedBrand(null);
                setNumRxns("");
                setPrescriptionFiles([]);
                setPrescriptionPreviews([]);
                prescriptionFileRefs.current = [];
                setValues({
                  ...values,
                  brandName: "",
                  brandId: "",
                  defaultRxnDuration: "",
                  noOfUnits: "",
                  allValue: "",
                  noRxns: "",
                });
              }
            }}
            options={brandOptions.map((brand) => ({
              value: brand.id,
              label: brand.name,
            }))}
            loading={fetchingBrands}
            placeholder={isRequired ? "Select Brand*" : "Select Brand"}
            showPlaceholderOption={false}
            className="w-full bg-gradient-to-r from-[#5368de] to-[#4ca39c] text-slate-300"
          />
        </div>
      );
    }

    // Dynamic camp selection - check if field is campName
    if (field.fieldName === "campName") {
      return (
        <div key={field.fieldName}>
          <CustomDropdown
            value={values.campId || ""}
            onChange={(value) => {
              const camp = campOptions.find((option) => option.id === value);
              if (camp) {
                setSelectedCamp(camp);
                setValues({
                  ...values,
                  campName: camp.name,
                  campId: camp.id,
                  defaultFactor: camp.defaultFactor || "",
                });
              } else {
                setSelectedCamp(null);
                setValues({
                  ...values,
                  campName: "",
                  campId: "",
                  defaultFactor: "",
                });
              }
            }}
            options={campOptions.map((camp) => ({
              value: camp.id,
              label: camp.name,
            }))}
            loading={fetchingCamps}
            placeholder={isRequired ? "Select Camp*" : "Select Camp"}
            showPlaceholderOption={false}
            className="w-full bg-gradient-to-r from-[#5368de] to-[#4ca39c] text-slate-800"
          />
        </div>
      );
    }

    if (field.fieldName === "speciality") {
      return (
        <div key={field.fieldName}>
          <CustomDropdown
            value={fieldValue}
            onChange={(value) => {
              setValues({
                ...values,
                speciality: value,
              });
            }}
            options={specialityOptions.map((option) => ({
              value: option.value,
              label: option.value,
            }))}
            placeholder="Select Speciality"
            showPlaceholderOption={true}
            className="w-full bg-gradient-to-r from-[#5368de] to-[#4ca39c] text-slate-300"
          />
        </div>
      );
    }

    // Handle dropdown type fields
    if (
      field.type === "dropdown" &&
      field.options &&
      Array.isArray(field.options)
    ) {
      const fieldLabel =
        field.fieldName.charAt(0).toUpperCase() +
        field.fieldName.slice(1).replace(/([A-Z])/g, " $1");

      const dropdownOptions = field.options
        .map((option, index) => {
          if (typeof option === "string") {
            return { value: option, label: option };
          } else if (typeof option === "object" && option !== null) {
            const optionValue = option.value || option.label || String(option);
            const optionLabel = option.label || option.value || String(option);
            return { value: optionValue, label: optionLabel };
          }
          return { value: String(index), label: String(option) };
        })
        .filter(Boolean);

      return (
        <div key={field.fieldName}>
          <CustomDropdown
            value={fieldValue}
            onChange={(value) => {
              setValues({
                ...values,
                [field.fieldName]: value,
              });
            }}
            options={dropdownOptions}
            placeholder={
              isRequired ? `Select ${fieldLabel}*` : `Select ${fieldLabel}`
            }
            showPlaceholderOption={!isRequired}
            className="w-full bg-gradient-to-r from-[#5368de] to-[#4ca39c] text-slate-800"
          />
        </div>
      );
    }

    // Conditional rendering for noOfUnits based on brand's countType
    if (field.fieldName === "noOfUnits") {
      if (selectedBrand && selectedBrand.countType === "value") {
        return null;
      }
      const isRequiredForBrand =
        selectedBrand?.countType === "unit" || isRequired;
      return (
        <div key={field.fieldName}>
          <input
            type="number"
            name={field.fieldName}
            value={fieldValue}
            onChange={handleChange}
            className="mt-0.5 block w-full rounded-xl bg-gradient-to-r from-[#5368de] to-[#4ca39c] px-2 py-1.5 text-sm text-slate-300 shadow-sm focus:border-primary focus:outline-none"
            placeholder={
              selectedBrand?.countType === "unit"
                ? "No. of Units*"
                : "No. of Units"
            }
            min="1"
            required={isRequiredForBrand}
          />
        </div>
      );
    }

    // Conditional rendering for allValue based on brand's countType
    if (field.fieldName === "allValue") {
      if (selectedBrand && selectedBrand.countType === "unit") {
        return null;
      }
      const isRequiredForBrand =
        selectedBrand?.countType === "value" || isRequired;
      return (
        <div key={field.fieldName}>
          <input
            type="number"
            name={field.fieldName}
            value={fieldValue}
            onChange={handleChange}
            className="mt-0.5 block w-full rounded-xl bg-gradient-to-r from-[#5368de] to-[#4ca39c] px-2 py-1.5 text-sm text-slate-300 shadow-sm focus:border-primary focus:outline-none"
            placeholder={
              selectedBrand?.countType === "value" ? "All Value*" : "All Value"
            }
            min="1"
            required={isRequiredForBrand}
          />
        </div>
      );
    }

    // Default input field
    const inputType =
      field.type === "number"
        ? "number"
        : field.fieldName === "mobNo"
        ? "tel"
        : "text";
    const placeholder =
      field.fieldName === "scCode"
        ? "MCL code" + (isRequired ? "*" : "")
        : field.fieldName.charAt(0).toUpperCase() +
          field.fieldName.slice(1).replace(/([A-Z])/g, " $1") +
          (isRequired ? "*" : "");

    return (
      <div
        key={field.fieldName}
        className={field.fieldName === "drName" ? "sm:col-span-2" : ""}
      >
        <input
          type={inputType}
          name={field.fieldName}
          value={fieldValue}
          onChange={handleChange}
          className="mt-0.5 block w-full rounded-xl bg-gradient-to-r from-[#5368de] to-[#4ca39c] px-2 py-1.5 text-sm text-white shadow-sm focus:border-primary focus:outline-none"
          placeholder={placeholder}
          min={field.type === "number" ? "1" : undefined}
          required={isRequired}
        />
      </div>
    );
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!user?.id) {
      toast.error("Unable to determine your user ID.");
      return;
    }

    if (!selectedActivityType) {
      toast.error("Please select an activity type.");
      return;
    }

    // For prescription activity, validate prescription files
    if (isPrescriptionActivity()) {
      if (!selectedBrand) {
        toast.error("Please select a brand first.");
        return;
      }

      if (!numRxns) {
        toast.error("Please select number of prescriptions.");
        return;
      }

      const hasAtLeastOnePrescription = prescriptionFiles.some(
        (file) => file !== null
      );
      if (!hasAtLeastOnePrescription) {
        toast.error("Please upload at least one prescription.");
        return;
      }

      // Validate all uploaded prescription files
      for (const file of prescriptionFiles) {
        if (file) {
          const fileName = file.name.toLowerCase();
          const fileType = file.type.toLowerCase();

          const isJpeg =
            fileType === "image/jpeg" ||
            fileType === "image/jpg" ||
            fileName.endsWith(".jpg") ||
            fileName.endsWith(".jpeg");

          if (!isJpeg) {
            toast.error(
              "Please upload only JPG or JPEG format images for prescriptions."
            );
            return;
          }
        }
      }
    } else {
      // For non-prescription activities, validate single uploadImage
      if (!values.uploadImage) {
        toast.error("Please upload proof.");
        return;
      }

      // Validate image file type
      if (values.uploadImage) {
        const fileName = values.uploadImage.name.toLowerCase();
        const fileType = values.uploadImage.type.toLowerCase();

        const isJpeg =
          fileType === "image/jpeg" ||
          fileType === "image/jpg" ||
          fileName.endsWith(".jpg") ||
          fileName.endsWith(".jpeg");

        if (!isJpeg) {
          toast.error("Please upload only JPG or JPEG format images.");
          return;
        }
      }
    }

    // Validate required fields
    const allFields = getAllFields();
    const missingFields = [];

    allFields.forEach((field) => {
      if (field.required) {
        const fieldValue = values[field.fieldName];
        if (field.type === "number" || field.type === "integer") {
          if (
            fieldValue === undefined ||
            fieldValue === null ||
            fieldValue === "" ||
            Number(fieldValue) <= 0
          ) {
            missingFields.push(field.fieldName);
          }
        } else {
          if (
            !fieldValue ||
            (typeof fieldValue === "string" && fieldValue.trim() === "")
          ) {
            missingFields.push(field.fieldName);
          }
        }
      }
    });

    // Validate brand-specific fields based on countType
    if (selectedBrand && allFields.find((f) => f.fieldName === "brandName")) {
      const hasNoOfUnitsField = allFields.find(
        (f) => f.fieldName === "noOfUnits"
      );
      const hasAllValueField = allFields.find(
        (f) => f.fieldName === "allValue"
      );

      if (selectedBrand.countType === "unit") {
        if (hasNoOfUnitsField && !values.noOfUnits) {
          missingFields.push("noOfUnits");
        }
      } else if (selectedBrand.countType === "value") {
        if (hasAllValueField && !values.allValue) {
          missingFields.push("allValue");
        }
      } else if (!selectedBrand.countType) {
        if (
          (hasNoOfUnitsField || hasAllValueField) &&
          !values.noOfUnits &&
          !values.allValue
        ) {
          missingFields.push("noOfUnits or allValue");
        }
      }
    }

    if (missingFields.length > 0) {
      toast.error(
        `Please fill all required fields: ${missingFields.join(", ")}`
      );
      return;
    }

    const formData = new FormData();

    // For prescription activity, append all prescription files
    if (isPrescriptionActivity()) {
      prescriptionFiles.forEach((file, index) => {
        if (file) {
          formData.append("uploadImage", file);
        }
      });
    } else {
      // For non-prescription activities, append single file
      formData.append("uploadImage", values.uploadImage);
    }

    formData.append("type", selectedActivityType.typeName);

    // Common fields
    formData.append("drName", values.drName || "");
    formData.append("speciality", values.speciality || "");
    formData.append("mobNo", values.mobNo || "");
    formData.append("scCode", values.scCode || "");

    // Activity-specific fields
    if (selectedActivityType.activitySpecificFields) {
      selectedActivityType.activitySpecificFields.forEach((field) => {
        if (field.fieldName === "rxnDuration") {
          return;
        }
        const value = values[field.fieldName];
        if (value !== undefined && value !== null && value !== "") {
          let finalValue;
          if (field.type === "number" || field.type === "integer") {
            const numValue = Number(value);
            if (!isNaN(numValue) && numValue > 0) {
              finalValue = numValue;
            } else {
              return;
            }
          } else {
            finalValue = typeof value === "string" ? value.trim() : value;
          }
          formData.append(field.fieldName, finalValue);
        }
      });
    }

    try {
      setSubmitting(true);

      const endpoint = `${BASE_URL}/api/mr/upload/${user.id}`;
      const typeName = selectedActivityType.typeName;
      const typeLabel =
        typeName?.toLowerCase() === "pob"
          ? "POB"
          : typeName.charAt(0).toUpperCase() + typeName.slice(1);
      const successMessage = `${typeLabel} uploaded successfully.`;

      await axios.post(endpoint, formData, {
        headers: {
          Authorization: token ? `Bearer ${token}` : undefined,
        },
      });

      // Show success modal
      setSuccessModal(successMessage);

      // Reset form
      setValues(initializeFormValues(selectedActivityType));
      setSelectedBrand(null);
      setSelectedCamp(null);
      setNumRxns("");
      setPrescriptionFiles([]);
      setPrescriptionPreviews([]);
      prescriptionFileRefs.current = [];
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch (error) {
      console.error("Upload failed:", error);
      const typeLabel = selectedActivityType.typeName;
      const message =
        error?.response?.data?.message ?? `Failed to upload ${typeLabel}.`;
      setErrorModal(message);
    } finally {
      setSubmitting(false);
    }
  };

  const role = user?.role?.toLowerCase?.() ?? "";

  // Upload page is only accessible to MRs
  if (role !== "mr") {
    return (
      <div
        className="min-h-screen bg-center bg-no-repeat bg-cover p-2 pb-16 text-slate-900 font-sans"
        style={{ backgroundImage: "url('/newAssets/bgMain.png')" }}
      >
        <div className="max-w-4xl mx-auto">
          <div className="rounded-2xl border border-slate-200 bg-white/80 px-4 py-5 shadow-sm backdrop-blur">
            <h1 className="text-xl font-semibold text-slate-800">
              Upload Activity
            </h1>
            <p className="mt-3 text-sm text-slate-500">
              This section is available only for MR users.{" "}
              {role === "flm" || role === "slm" || role === "tlm" ? (
                <>
                  Visit the{" "}
                  <Link to="/actions" className="text-primary underline">
                    Actions
                  </Link>{" "}
                  page to review pending approvals.
                </>
              ) : (
                "Please sign in as an MR to access this page."
              )}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const getUploadTypeLabel = () => {
    if (!selectedActivityType) return "Upload";
    const typeName = selectedActivityType.typeName;
    return typeName?.toLowerCase() === "pob"
      ? "POB"
      : typeName.charAt(0).toUpperCase() + typeName.slice(1);
  };

  const allFields = getAllFields();

  return (
    <div
      className="min-h-screen bg-center bg-no-repeat bg-cover p-2 pb-16 text-slate-900 font-sans"
      style={{ backgroundImage: "url('/newAssets/bgMain.png')" }}
    >
      <div className="max-w-4xl mx-auto space-y-2">
        <div className="rounded-2xl bg-gradient-to-r from-[#6600cc] via-[#9966ff] to-[#6633ff] text-slate-700 shadow-inner shadow-indigo-200 px-2 py-2 shadow-sm backdrop-blur">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-base font-semibold tracking-wide text-slate-200 sm:text-lg capitalize">
              Upload {getUploadTypeLabel()}
            </h1>
            <div className="flex items-center gap-2">
              <label className="text-[11px] font-semibold tracking-wide text-slate-200 capitalize whitespace-nowrap">
                Type:
              </label>
              <CustomDropdown
                value={selectedActivityType?.id || ""}
                onChange={(value) => {
                  const activityType = activityTypes.find(
                    (at) => at.id === value
                  );
                  setSelectedActivityType(activityType || null);
                }}
                options={activityTypes.map((at) => ({
                  value: at.id,
                  label:
                    at.typeName?.toLowerCase() === "pob"
                      ? "POB"
                      : at.typeName.charAt(0).toUpperCase() +
                        at.typeName.slice(1),
                }))}
                loading={fetchingActivityTypes}
                placeholder="Select Type"
                showPlaceholderOption={false}
                size="sm"
                className="text-[11px] font-semibold tracking-wide bg-gradient-to-r from-[#1c3a82] to-[#000078] text-slate-300"
              />
            </div>
          </div>
        </div>

        {selectedActivityType && (
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl bg-gradient-to-r from-[#1c3a82] to-[#000078] p-2 pb-30 shadow-sm sm:p-2.5"
          >
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {/* Upload Proof Section - Only for non-prescription activities */}
              {!isPrescriptionActivity() && (
                <div className="sm:col-span-2 lg:col-span-3">
                  <label
                    htmlFor="uploadImage"
                    className="text-[11px] font-semibold tracking-wide text-slate-200 capitalize mb-1 block"
                  >
                    Upload Proof <span className="text-rose-500">*</span>
                  </label>
                  <div className="mt-0.5 relative">
                    <label
                      htmlFor="uploadImage"
                      className="flex flex-col items-center justify-center w-full rounded-xl border-2 border-dashed border-white px-4 py-6 cursor-pointer hover:border-primary hover:bg-primary/5 transition-colors"
                    >
                      <div className="flex flex-col items-center justify-center">
                        <svg
                          className="w-10 h-10 mb-2 text-slate-100"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                          xmlns="http://www.w3.org/2000/svg"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                          />
                        </svg>
                        <p className="mb-1 text-sm font-semibold text-white">
                          {values.uploadImage
                            ? values.uploadImage.name
                            : "Click to upload"}
                        </p>
                        <p className="text-xs text-white">
                          {values.uploadImage
                            ? "Click to change file"
                            : "JPG, JPEG up to 2MB"}
                        </p>
                      </div>
                      <input
                        id="uploadImage"
                        name="uploadImage"
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/jpg"
                        onChange={handleChange}
                        className="hidden"
                      />
                    </label>
                    {values.uploadImage && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setValues((prev) => ({ ...prev, uploadImage: null }));
                          if (fileInputRef.current) {
                            fileInputRef.current.value = "";
                          }
                        }}
                        className="absolute top-2 right-2 rounded-full bg-rose-500 text-white p-1 hover:bg-rose-600 transition-colors shadow-sm"
                        aria-label="Clear file"
                      >
                        <svg
                          className="w-4 h-4"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                          xmlns="http://www.w3.org/2000/svg"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M6 18L18 6M6 6l12 12"
                          />
                        </svg>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Render all fields dynamically */}
              {allFields.map((field) => renderField(field))}

              {/* No. Rxns Dropdown - Only for prescription activity after brand selection */}
              {/* {isPrescriptionActivity() && selectedBrand && (
                <div>
                  <label className="text-[11px] font-semibold tracking-wide text-slate-200 capitalize mb-1 block">
                    No. Rxns <span className="text-rose-500">*</span>
                  </label>
                  <CustomDropdown
                    value={numRxns}
                    onChange={handleNumRxnsChange}
                    options={getRxnOptions()}
                    placeholder="Select"
                    showPlaceholderOption={false}
                    className="w-full bg-gradient-to-r from-[#5368de] to-[#4ca39c] text-slate-300"
                  />
                </div>
              )} */}

              {/* Multiple Prescription Upload Section - Only show after No. Rxns is selected */}
              {isPrescriptionActivity() && selectedBrand && numRxns && (
                <div className="sm:col-span-2 lg:col-span-3">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[11px] font-semibold tracking-wide text-slate-200 capitalize">
                      Upload Proofs{" "}
                      <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[9px] font-medium text-slate-300 bg-white/10 px-1.5 py-0.5 rounded-full">
                      {prescriptionFiles.filter((f) => f !== null).length} /{" "}
                      {numRxns}
                    </span>
                  </div>

                  <div className="grid gap-2 grid-cols-3 sm:grid-cols-4 lg:grid-cols-6">
                    {prescriptionFiles.map((file, index) => (
                      <div key={index} className="relative">
                        <label
                          htmlFor={`prescription-${index}`}
                          className={`block relative overflow-hidden rounded-lg border transition-all duration-200 ${
                            prescriptionPreviews[index]
                              ? "border-emerald-400/60 bg-emerald-900/20"
                              : "border-dashed border-slate-400/50 bg-slate-800/30 hover:border-primary/60"
                          } cursor-pointer aspect-square`}
                        >
                          {prescriptionPreviews[index] ? (
                            <div className="relative w-full h-full">
                              <img
                                src={prescriptionPreviews[index]}
                                alt={`Proof ${index + 1}`}
                                className="w-full h-full object-cover"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
                              <div className="absolute bottom-1 left-1 right-1">
                                <p className="text-[8px] font-medium text-white truncate">
                                  {file?.name}
                                </p>
                              </div>
                            </div>
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center p-2">
                              <svg
                                className="w-5 h-5 text-slate-300 mb-1"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                                xmlns="http://www.w3.org/2000/svg"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M12 4v16m8-8H4"
                                />
                              </svg>
                              <p className="text-[9px] font-semibold text-slate-200">
                                Proof {index + 1}
                              </p>
                            </div>
                          )}
                          <input
                            id={`prescription-${index}`}
                            ref={(el) =>
                              (prescriptionFileRefs.current[index] = el)
                            }
                            type="file"
                            accept="image/jpeg,image/jpg"
                            onChange={(e) =>
                              handlePrescriptionFileChange(index, e)
                            }
                            className="hidden"
                          />
                        </label>

                        {/* Clear button */}
                        {file && (
                          <button
                            type="button"
                            onClick={() => clearPrescriptionFile(index)}
                            className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-rose-500 text-white flex items-center justify-center hover:bg-rose-600 transition-colors shadow-md"
                            aria-label="Clear"
                          >
                            <svg
                              className="w-3 h-3"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                              xmlns="http://www.w3.org/2000/svg"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2.5}
                                d="M6 18L18 6M6 6l12 12"
                              />
                            </svg>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Compact upload hint */}
                  <p className="mt-1.5 text-[9px] text-slate-400 flex items-center gap-1">
                    <svg
                      className="w-3 h-3"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                      />
                    </svg>
                    JPG/JPEG only, max 2MB per file
                  </p>
                </div>
              )}

              {/* Dynamic Default Factor Display - show if brandName field exists and brand is selected */}
              {allFields.find((f) => f.fieldName === "brandName") &&
                selectedBrand &&
                values.defaultRxnDuration && (
                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between rounded-xl border border-dashed border-slate-200 bg-gradient-to-r from-[#5368de] to-[#4ca39c] text-slate-300 px-2 py-1.5 text-sm ">
                      <span className="text-[11px] font-semibold text-slate-400 capitalize">
                        Default Factor
                      </span>
                      <span className="text-base font-semibold text-slate-900">
                        {values.defaultRxnDuration || "—"}
                      </span>
                    </div>
                  </div>
                )}

              {/* Dynamic Default Factor Display - show if campName field exists and camp is selected */}
              {allFields.find((f) => f.fieldName === "campName") &&
                selectedCamp &&
                values.defaultFactor && (
                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between rounded-xl border border-dashed bg-gradient-to-r from-[#5368de] to-[#4ca39c] text-slate-300 bg-slate-50 px-2 py-1.5 text-sm ">
                      <span className="text-[11px] font-semibold text-slate-400 capitalize">
                        Default Factor
                      </span>
                      <span className="text-base font-semibold text-slate-900">
                        {values.defaultFactor || "—"}
                      </span>
                    </div>
                  </div>
                )}
            </div>

            <div className="mt-2 flex justify-center">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-full border-primary/40 bg-gradient-to-r from-[#6600cc] via-[#9966ff] to-[#6633ff] text-white shadow-inner shadow-indigo-200 px-4 py-1.5 text-sm font-semibold text-primary shadow-sm transition hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? "Submitting..." : "Submit"}
              </button>
            </div>
          </form>
        )}

        {!selectedActivityType && !fetchingActivityTypes && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center">
            <p className="text-slate-500">
              No activity types available. Please contact administrator.
            </p>
          </div>
        )}
      </div>

      {/* Success Modal */}
      {successModal && (
        <SuccessModal
          message={successModal}
          onClose={() => setSuccessModal(null)}
        />
      )}

      {/* Error Modal */}
      {errorModal && (
        <ErrorModal
          message={errorModal}
          onClose={() => setErrorModal(null)}
        />
      )}
    </div>
  );
};

// Success Modal Component
const SuccessModal = ({ message, onClose }) => {
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 px-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Success message"
    >
      <div
        className="w-full max-w-md rounded-2xl border border-white from-[#1c3a82] to-[#000078] bg-gradient-to-r p-6 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-3 mb-4">
          <div className="flex-shrink-0 w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center">
            <svg
              className="w-6 h-6 text-emerald-600"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M5 13l4 4L19 7"
              />
            </svg>
          </div>
          <h2 className="text-lg font-semibold text-white">Success</h2>
        </div>
        <p className="text-sm text-white mb-6">{message}</p>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center rounded-full border-primary/40 bg-gradient-to-r from-[#6600cc] via-[#9966ff] to-[#6633ff] text-white shadow-inner shadow-indigo-200 px-4 py-2 text-sm font-semibold text-primary shadow-sm transition hover:bg-emerald-600"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
};

// Error Modal Component
const ErrorModal = ({ message, onClose }) => {
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 px-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Error message"
    >
      <div
        className="w-full max-w-md rounded-2xl border border-white from-[#1c3a82] to-[#000078] bg-gradient-to-r p-6 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-3 mb-4">
          <div className="flex-shrink-0 w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center">
            <svg
              className="w-6 h-6 text-rose-600"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </div>
          <h2 className="text-lg font-semibold text-white">Error</h2>
        </div>
        <p className="text-sm text-white mb-6">{message}</p>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center rounded-full border border-rose-200 bg-rose-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-600"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
};

export default Upload;
