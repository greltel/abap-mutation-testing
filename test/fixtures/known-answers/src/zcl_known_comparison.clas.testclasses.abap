CLASS ltc_test DEFINITION FINAL
  FOR TESTING RISK LEVEL HARMLESS DURATION SHORT.

  PRIVATE SECTION.
    METHODS is_large FOR TESTING.
    METHODS is_small FOR TESTING.
    METHODS is_equal FOR TESTING.
ENDCLASS.


CLASS ltc_test IMPLEMENTATION.
  METHOD is_large.
    cl_abap_unit_assert=>assert_equals( exp = abap_true act = zcl_known_comparison=>is_large( 11 ) ).
    cl_abap_unit_assert=>assert_equals( exp = abap_false act = zcl_known_comparison=>is_large( 5 ) ).
  ENDMETHOD.

  METHOD is_small.
    cl_abap_unit_assert=>assert_equals( exp = abap_true act = zcl_known_comparison=>is_small( 9 ) ).
    cl_abap_unit_assert=>assert_equals( exp = abap_false act = zcl_known_comparison=>is_small( 10 ) ).
  ENDMETHOD.

  METHOD is_equal.
    cl_abap_unit_assert=>assert_equals( exp = abap_true act = zcl_known_comparison=>is_equal( a = 1 b = 1 ) ).
    cl_abap_unit_assert=>assert_equals( exp = abap_false act = zcl_known_comparison=>is_equal( a = 1 b = 2 ) ).
  ENDMETHOD.
ENDCLASS.
