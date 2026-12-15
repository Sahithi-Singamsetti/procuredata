import sys
from pathlib import Path

import pytest

MODULE_DIR = Path(__file__).resolve().parents[2]
SRC_PATH = MODULE_DIR / "src"

if str(SRC_PATH) not in sys.path:
    sys.path.insert(0, str(SRC_PATH))

from embeddings import folder_size_mb, prepare_embedding_text  # noqa: E402


def test_keeps_words_in_order_and_lowercases():
    text = "TASK ORDER 144- DELL PowerEdge R760XS server (FY25)"

    # Numbers with two or more digits (144, R760XS, FY25) are dropped.
    assert prepare_embedding_text(text) == "task order - dell poweredge server ( )"


def test_removes_igf_tags_and_contract_numbers_but_keeps_single_digits():
    text = "IGF::OT::IGF 80NSSC25PB157 Repair of Building 4 roof"

    assert prepare_embedding_text(text) == "repair of building 4 roof"


@pytest.mark.parametrize("value", [None, "nan", "", "   "])
def test_empty_input_gives_empty_text(value):
    assert prepare_embedding_text(value) == ""


def test_long_text_is_cut():
    assert len(prepare_embedding_text("word " * 1000, max_chars=50)) == 50


def test_folder_size(tmp_path):
    (tmp_path / "a.bin").write_bytes(b"x" * 1024 * 1024)
    (tmp_path / "sub").mkdir()
    (tmp_path / "sub" / "b.bin").write_bytes(b"x" * 1024 * 512)

    assert folder_size_mb(tmp_path) == pytest.approx(1.5)
    assert folder_size_mb(tmp_path / "missing") == 0.0
