CLASS ltc_test DEFINITION FINAL
  FOR TESTING RISK LEVEL HARMLESS DURATION SHORT.

  PRIVATE SECTION.
    METHODS yes FOR TESTING.
    METHODS no FOR TESTING.
    METHODS number FOR TESTING.
ENDCLASS.


CLASS ltc_test IMPLEMENTATION.
  METHOD yes.
    cl_abap_unit_assert=>assert_equals( exp = abap_true act = zcl_known_boolean=>yes( ) ).
  ENDMETHOD.

  METHOD no.
    cl_abap_unit_assert=>assert_equals( exp = abap_false act = zcl_known_boolean=>no( ) ).
  ENDMETHOD.

  METHOD number.
    cl_abap_unit_assert=>assert_equals( exp = 1 act = zcl_known_boolean=>number( abap_true ) ).
    cl_abap_unit_assert=>assert_equals( exp = 2 act = zcl_known_boolean=>number( abap_false ) ).
  ENDMETHOD.
ENDCLASS.
