import streamlit as st

st.title("05 · Product Classification")
st.caption("Project 5")
st.success(
    "Module 5 is complete. On 1,705 test descriptions the TF-IDF model is right "
    "67.5% of the time (keyword rules: 45.1%), and its High-confidence answers "
    "are right 93% of the time."
)
st.info(
    "This module is available in the React app (Product Classification page), which "
    "classifies typed or uploaded descriptions and has the Results view, including "
    "the bonus comparison with embeddings. This legacy Streamlit app is not being "
    "developed further. Details: modules/05_product_classification/README.md"
)
