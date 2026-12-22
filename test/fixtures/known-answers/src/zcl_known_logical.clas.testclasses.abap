CLASS ltc_test DEFINITION FINAL
  FOR TESTING RISK LEVEL HARMLESS DURATION SHORT.

  PRIVATE SECTION.
    METHODS both FOR TESTING.
    METHODS either FOR TESTING.
    METHODS is_between FOR TESTING.
ENDCLASS.


CLASS ltc_test IMPLEMENTATION.
  METHOD both.
    cl_abap_unit_assert=>assert_equals( exp = abap_true act = zcl_known_logical=>both( a = 1 b = 1 ) ).
    cl_abap_unit_assert=>assert_equals( exp = abap_false act = zcl_known_logical=>both( a = 0 b = 0 ) ).
  ENDMETHOD.

  METHOD either.
    cl_abap_unit_assert=>assert_equals( exp = abap_true act = zcl_known_logical=>either( a = 1 b = 0 ) ).
    cl_abap_unit_assert=>assert_equals( exp = abap_false act = zcl_known_logical=>either( a = 0 b = 0 ) ).
  ENDMETHOD.

  METHOD is_between.
    cl_abap_unit_assert=>assert_equals( exp = abap_true act = zcl_known_logical=>is_between( 2 ) ).
    cl_abap_unit_assert=>assert_equals( exp = abap_false act = zcl_known_logical=>is_between( 3 ) ).
  ENDMETHOD.
ENDCLASS.
