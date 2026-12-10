cmake_minimum_required(VERSION 3.24)
project(jontranslate LANGUAGES CXX)

if(NOT MSVC OR NOT WIN32 OR NOT CMAKE_SIZEOF_VOID_P EQUAL 8)
  message(FATAL_ERROR "jontranslate is prepared for Windows x64 with MSVC")
endif()

get_filename_component(PROJECT_ROOT "${CMAKE_CURRENT_LIST_DIR}/../.." ABSOLUTE)
set(CT2_ROOT "${PROJECT_ROOT}/.local/translation/sources/CTranslate2")
set(CT2_BUILD "${PROJECT_ROOT}/.local/translation/build/ct2")
set(SPM_ROOT "${PROJECT_ROOT}/.local/translation/sources/sentencepiece")
set(SPM_BUILD "${PROJECT_ROOT}/.local/translation/build/sentencepiece")

add_executable(jontranslate jontranslate.cpp)
set_property(TARGET jontranslate PROPERTY CXX_STANDARD 17)
set_property(TARGET jontranslate PROPERTY CXX_STANDARD_REQUIRED ON)
set_property(TARGET jontranslate PROPERTY MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")
target_compile_definitions(jontranslate PRIVATE _CRT_SECURE_NO_WARNINGS WIN32_LEAN_AND_MEAN NOMINMAX)
target_include_directories(jontranslate PRIVATE
  "${CT2_ROOT}/include"
  "${SPM_ROOT}/src"
)
file(GLOB CT2_RUY_LIBS
  "${CT2_BUILD}/third_party/ruy/ruy/Release/*.lib"
  "${CT2_BUILD}/third_party/ruy/ruy/profiler/Release/*.lib"
  "${CT2_BUILD}/third_party/ruy/third_party/cpuinfo/Release/*.lib"
  "${CT2_BUILD}/third_party/ruy/third_party/cpuinfo/deps/clog/Release/*.lib"
  "${CT2_BUILD}/third_party/cpu_features/Release/*.lib"
  "${CT2_BUILD}/third_party/cpu_features/utils.dir/Release/*.lib"
)
target_link_libraries(jontranslate PRIVATE
  "${CT2_BUILD}/Release/ctranslate2.lib"
  "${SPM_BUILD}/src/Release/sentencepiece.lib"
  ${CT2_RUY_LIBS}
)
set_target_properties(jontranslate PROPERTIES RUNTIME_OUTPUT_DIRECTORY "${PROJECT_ROOT}/.local/translation/bin")
set_target_properties(jontranslate PROPERTIES RUNTIME_OUTPUT_DIRECTORY_RELEASE "${PROJECT_ROOT}/.local/translation/bin")
