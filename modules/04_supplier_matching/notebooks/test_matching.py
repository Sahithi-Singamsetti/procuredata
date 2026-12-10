
import sys
from pathlib import Path

# Make the Module 4 source folder accessible.
PROJECT_ROOT = Path(__file__).resolve().parents[3]
SRC_PATH = PROJECT_ROOT / "modules" / "04_supplier_matching" / "src"

sys.path.insert(0, str(SRC_PATH))

from matching import calculate_similarity


TEST_CASES = [
    {
        "name_a": "BOEING",
        "name_b": "THE BOEING COMPANY",
        "expected": "Near-Exact Match"
    },
    {
        "name_a": "NORTHROP GRUMMAN SYSTEMS",
        "name_b": "NORTHROP GRUMMAN SYSTEMS CORP",
        "expected": "Near-Exact Match"
    },
    {
        "name_a": "HONEYWELL INTERNATIONAL",
        "name_b": "HONEYWELL INTL",
        "expected": "Near-Exact Match"
    },
    {
        "name_a": "LOCKHEED MARTIN",
        "name_b": "LOCKHEED MARTIN CORPORATION",
        "expected": "Near-Exact Match"
    },
    {
        "name_a": "CALIFORNIA INSTITUTE OF TECHNOLOGY",
        "name_b": "CITY OF COCOA",
        "expected": "Weak Match"
    },
    {
        "name_a": "LOCKHEED MARTIN",
        "name_b": "GENERAL ELECTRIC",
        "expected": "Weak Match"
    },
    {
        "name_a": "UNIVERSITY OF WASHINGTON",
        "name_b": "WASHINGTON STATE UNIVERSITY",
        "expected": "Weak Match"
    },
    {
        "name_a": "UNIVERSITY OF FLORIDA",
        "name_b": "FLORIDA STATE UNIVERSITY",
        "expected": "Weak Match"
    }
]


def run_tests():

    passed = 0
    failed = 0

    print("=" * 75)
    print("SUPPLIER NAME SIMILARITY TESTING")
    print("=" * 75)

    for test in TEST_CASES:

        name_a = test["name_a"]
        name_b = test["name_b"]
        expected = test["expected"]

        scores = calculate_similarity(name_a, name_b)

        actual = scores["match_category"]
        result = "PASS" if actual == expected else "FAIL"

        print(f"\nSupplier A: {name_a}")
        print(f"Supplier B: {name_b}")
        print(f"Expected: {expected}")

        print(f"Character Score: {scores['ratio']}")
        print(f"Token Sort Score: {scores['token_sort_score']}")
        print(f"Token Set Score: {scores['token_set_score']}")
        print(f"Meaningful Score: {scores['meaningful_score']}")

        print(
            "Shared Distinctive Tokens: "
            f"{scores['shared_distinctive_tokens']}"
        )

        print(f"Final Score: {scores['final_score']}")
        print(f"Actual Classification: {actual}")
        print(f"Result: {result}")

        if result == "PASS":
            passed += 1
        else:
            failed += 1

    print("\n" + "=" * 75)
    print("TEST SUMMARY")
    print("=" * 75)

    print(f"Passed: {passed}")
    print(f"Failed: {failed}")
    print(f"Total: {len(TEST_CASES)}")

    if failed == 0:
        print("\nAll tests passed!")
    else:
        print("\nSome tests failed. Review the results above.")


if __name__ == "__main__":
    run_tests()
